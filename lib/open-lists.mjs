// open-lists.mjs - a prop that lists some values and takes others too, and a component that takes props beyond its own.
//
// `'primary' | 'danger' | (string & {})` is written so an editor offers two names and any text is still right. Read as
// two names and no more, it made every other text a mistake. The names stay the values an agent is offered; beside them
// is what else the type takes, and a value is only wrong when neither has it.
//
//   memberKinds(member)     → what one member of a union takes besides words listed ('text', 'number', 'boolean',
//                             'object', and 'unread' for a name nobody could follow), or null for a listed word
//   noteOpen(list, kinds)   → keeps, beside a list of values, what else its type takes
//   openOf(list)            → those kinds, or null for a closed list
//   takesValue(def, value)  → 'yes' | 'no' | 'unread' (def: { options, open })
//   valueWords(def)         → the values as an index writes them: ['s', 'm', 'any other text']
//   takesName(list, name)   → whether a component takes this name beyond the props listed for it (list: propList)
//   notRead(tag, name, list) → the note for a name not in a list that is not whole
//   listNote(list)          → what to say of its list of props: that it goes on, or what its element adds. null: nothing
// Pure.

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

const ANY_TEXT = /^(?:string|(?:string\s*&\s*(?:\{\s*\}|(?:Record|NonNullable|object)\b.*)|(?:\{\s*\}|Record\s*<.*>)\s*&\s*string))$/;
const CONTENT = /^(?:React\.)?(?:ReactNode|ReactChild|VNodeChild)\b/;
export function memberKinds(member) {
  let t = String(member ?? '').replace(/\s+/g, ' ').trim();
  while (/^\(.*\)$/.test(t) && !/\)\s*=>/.test(t)) t = t.slice(1, -1).trim();
  if (!t || /^(['"])[^'"]*\1$/.test(t) || /^`[^`$]*`$/.test(t) || /^(?:undefined|null|void|never)$/.test(t)) return null;
  if (ANY_TEXT.test(t) || /^`[\s\S]*`$/.test(t)) return ['text'];   // `${number}px`: a pattern of text
  if (/^(?:any|unknown)$/.test(t)) return ['text', 'number', 'boolean', 'object'];
  if (CONTENT.test(t)) return ['text', 'number', 'boolean', 'object'];
  if (/^(?:number|bigint|-?\d[\d.]*)$/.test(t)) return ['number'];
  if (/^(?:boolean|true|false)$/.test(t)) return ['boolean'];
  if (/^[{[]|\[\]$|=>|^(?:object|Array|ReadonlyArray|Record|Partial|Function|Date)\b/.test(t)) return ['object'];
  return ['unread'];
}

const OPEN = new WeakMap();
export const noteOpen = (list, kinds) => { const all = [...new Set(kinds ?? [])]; if (list && all.length) OPEN.set(list, all); return list; };
export const openOf = (list) => (list && OPEN.get(list)) || null;

export function takesValue(def, value) {
  const options = def?.options ?? [], open = def?.open ?? [];
  if (options.map(String).includes(String(value)) && typeof value !== 'boolean') return 'yes';
  if (options.includes(value)) return 'yes';
  const kind = value === null ? 'object' : typeof value;
  const numeric = kind === 'number' || (kind === 'string' && /^-?\d+(?:\.\d+)?$/.test(value));
  if (kind === 'string' && (open.includes('text') || (open.includes('boolean') && /^(?:true|false)$/.test(value)))) return 'yes';
  if (numeric && (open.includes('number') || open.includes('text'))) return 'yes';
  if ((kind === 'boolean' || kind === 'object') && open.includes(kind)) return 'yes';
  return open.includes('unread') ? 'unread' : 'no';
}

const ALSO = { text: 'any other text', number: 'any number', boolean: 'true or false', object: 'an object', unread: 'others not read' };
export const valueWords = (def, values = def?.options ?? def?.values ?? []) => [...values.map(String), ...(def?.open ?? []).filter((k, _, all) => k !== 'number' || !all.includes('text')).map((k) => ALSO[k] ?? k)];

// ── What an HTML element takes ────────────────────────────────────────────────
// A component that hands on what it is given takes what the element it draws takes. Names as React or HTML write them,
// compared without their case or their hyphens.
const words = (s) => new Set(s.split(/\s+/).filter(Boolean).map(norm));
const EVERY = words('accesskey autocapitalize autofocus class className contenteditable dir draggable enterkeyhint exportparts hidden id inert inputmode is itemid itemprop itemref itemscope itemtype key lang nonce part popover ref role slot spellcheck style tabindex title translate children dangerouslySetInnerHTML suppressHydrationWarning suppressContentEditableWarning innerHTML textContent');
const FORM = 'form name disabled', SUBMIT = 'formaction formenctype formmethod formnovalidate formtarget', PRESS = 'popovertarget popovertargetaction command commandfor';
const LOAD = 'src crossorigin loading referrerpolicy', PLAY = 'src autoplay controls controlslist crossorigin loop muted preload disableremoteplayback';
const DRAWN = 'width height viewBox fill fillOpacity fillRule stroke strokeWidth strokeLinecap strokeLinejoin strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity opacity color transform x y x1 x2 y1 y2 cx cy r rx ry d points preserveAspectRatio xmlns clipPath clipRule mask filter focusable pathLength href version overflow display visibility pointerEvents vectorEffect';
const OWN = {
  a: words('href target rel download hreflang ping referrerpolicy type'),
  area: words('alt coords shape href target rel download ping referrerpolicy'),
  audio: words(PLAY), video: words(`${PLAY} poster width height playsinline disablepictureinpicture`),
  blockquote: words('cite'), q: words('cite'), del: words('cite datetime'), ins: words('cite datetime'),
  button: words(`${FORM} ${SUBMIT} ${PRESS} type value`),
  canvas: words('width height'), col: words('span'), colgroup: words('span'), data: words('value'),
  details: words('open name'), dialog: words('open closedby'), embed: words('src type width height'), fieldset: words(FORM),
  form: words('action method enctype novalidate target autocomplete name rel acceptCharset'),
  iframe: words(`${LOAD} srcdoc name sandbox allow allowfullscreen width height frameborder`),
  img: words(`${LOAD} alt srcset sizes width height decoding fetchpriority ismap usemap`),
  input: words(`${FORM} ${SUBMIT} ${PRESS} type value defaultValue checked defaultChecked accept alt autocomplete capture dirname list max maxlength min minlength multiple pattern placeholder readonly required size src step width height`),
  label: words('for htmlFor form'), li: words('value'), link: words('href rel as type media sizes crossorigin integrity referrerpolicy disabled'), map: words('name'), meter: words('value min max low high optimum form'),
  object: words('data type name form width height'), ol: words('reversed start type'), optgroup: words('disabled label'), option: words('disabled label selected value'),
  output: words('for htmlFor form name'), progress: words('value max'), select: words(`${FORM} autocomplete multiple required size value defaultValue`),
  source: words('src srcset sizes type media width height'), table: words('align bgcolor border cellpadding cellspacing frame rules summary width'),
  td: words('colspan rowspan headers align valign width height'), th: words('colspan rowspan headers scope abbr align valign width height'),
  textarea: words(`${FORM} autocomplete cols dirname maxlength minlength placeholder readonly required rows value defaultValue wrap`),
  time: words('datetime'), track: words('src kind srclang label default'), svg: words(DRAWN),
};
export const elementTakes = (element, name) => /^(?:aria|data)-/.test(name) || /^on[A-Z]/.test(name) || EVERY.has(norm(name)) || (element === 'any' ? Object.values(OWN).some((s) => s.has(norm(name))) : !!OWN[element]?.has(norm(name)));

export function takesName(list, name) {
  if (!list) return false;
  const n = norm(name);
  if (list.names?.some((x) => norm(x) === n)) return true;
  if (list.without?.some((x) => norm(x) === n)) return false;
  return !!list.elements?.some((e) => elementTakes(e, String(name)));
}

const orList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`);
export function listNote(list) {
  if (!list) return null;
  const own = (list.elements ?? []).filter((e) => e === 'any' || OWN[e]);
  const element = !list.elements?.length ? null : own.includes('any') || !own.length ? 'any HTML attribute' : `the attributes of ${orList(own.map((e) => `<${e}>`))}`;
  const also = [element && `${element}${list.without?.length ? ` except ${list.without.join(', ')}` : ''}`, list.names?.length ? list.names.join(', ') : null].filter(Boolean).join(', and ');
  const said = [list.whole ? null : `this list of props is not complete: ${list.why}. One that is not here may still be right`, also ? `also takes ${also}` : null].filter(Boolean);
  return said.length ? said.join('. It ') : null;
}
export const notRead = (tag, name, list) => `${tag} has no prop "${name}" in what was read, and its list of props is not complete (${list.why}): keep it when its own code or its types have it`;
