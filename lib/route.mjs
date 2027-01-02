// route.mjs - the request, as the person wrote it, routed by the engine to a recipe and the exact command
// ("if a decision can be made deterministically, the model does not make it").
//
//   rms-design-system-engine --route "<the request, as written>"
//
// The agent's first step for every request. Picking the recipe, the scope and the command was the model's
// decision, and the evaluation showed smaller models get it wrong (a question answered from memory, the wrong
// recipe, a pasted step list followed or asked about). Here it is a fixed table, tested, the same on any
// model, in English and Portuguese. route() is pure: projectState() reads the project for it.
import { kindOf } from './system-kinds.mjs';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { PLACES as WRITE_PLACES, mayWrite } from './writes.mjs';
import { codeRoots } from './code-roots.mjs';
import { createPairing } from './component-pairing.mjs';
import { memberOf } from './construction-grammar.mjs';
import { join, relative, basename } from 'node:path';
import { forMcp } from './mcp.mjs';
import { slashed } from './shown-path.mjs';
import { hasCode } from './has-code.mjs';
import { isTestFile, isTestFolder, isStoryFile } from './test-files.mjs';

// What the router needs from the project: is there a config, which components, when the snapshots were
// captured (the oldest _updated stamp, as a date), and the command to write (the engine's path when the
// terminal command is not on PATH).
export function projectState(ROOT, { engineDir, env = process.env } = {}) {
  const hasConfig = existsSync(join(ROOT, 'ds-config.json'));
  let conf = {};
  try { conf = hasConfig ? JSON.parse(readFileSync(join(ROOT, 'ds-config.json'), 'utf8')) : {}; } catch { /* unreadable: the defaults */ }
  const read = (rel) => { try { return JSON.parse(readFileSync(join(ROOT, rel), 'utf8')); } catch { return null; } };
  const structure = read(conf.paths?.snapshotStructure ?? 'src/figma-structure.snapshot.json');
  const vars = read(conf.paths?.snapshotVars ?? 'src/figma-vars.snapshot.json');
  const stamps = [structure?._updated, vars?._updated].filter(Boolean).map((u) => new Date(u)).filter((d) => !Number.isNaN(d.getTime()));
  const oldest = stamps.length ? new Date(Math.min(...stamps)) : null;
  const onPath = String(env.PATH ?? '').split(':').some((d) => d && existsSync(join(d, 'rms-design-system-engine')));
  // The names this folder's system goes by (its config, its package, its folder), so a request that names another
  // system is told apart; and whether this session runs in the cloud, where a folder on the person's computer cannot be read.
  let pkg = null; try { pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).name ?? null; } catch { /* no package.json */ }
  return {
    hasConfig,
    names: [conf.name, pkg, basename(ROOT)].filter(Boolean),
    cloud: env.CLAUDE_CODE_REMOTE === 'true',
    build: conf.build === true,
    // Set up from its code alone: no Figma file to read, and no Figma variables captured (what the WordPress theme is made from).
    noFigma: hasConfig && conf.figmaFileKey === '' && !conf.figmaSourceKey && !vars,
    // Nothing set up and no code here: a request that needs only Figma (the WordPress theme) is set up here from it.
    noCode: !hasConfig && !hasCode(ROOT),
    pages: uiFiles(ROOT),
    rawColours: rawColoursOf(structure?.components ?? {}),
    components: withCodeNames(Object.keys(structure?.components ?? {}), () => createPairing({ ROOT, cfg: conf }).codeOnly()),
    snapshotDate: oldest ? oldest.toISOString().slice(0, 10) : null,
    // What this project lets the engine change, one answer per place, as this run reads them (writes.mjs).
    writes: Object.fromEntries(WRITE_PLACES.map((p) => [p, mayWrite(conf, p, { ci: !!env.CI }).answer])),
    cmd: onPath || !engineDir ? 'rms-design-system-engine' : `node ${shellPath(slashed(join(engineDir, 'audit.mjs')))}`,   // said with forward slashes, as Windows takes them too
  };
}

// A path as a shell reads it: quoted when it holds a space or a character the shell would act on (an engine kept in
// "My Drive/tools"), as it is, so the command reads as before, when it holds none.
// A backslash is never left to the shell: unquoted it escapes whatever follows, and inside double quotes it escapes a
// quote, so a folder whose name ends in one would end the quoted path and break the command.
export const shellPath = (p) => (/^[\w@%+=:,./-]+$/.test(p) ? p : `"${String(p).replace(/(["$`\\])/g, '\\$1')}"`);   // in double quotes, as the hooks' own command is

// Figma's components and the ones only the code has (HbChip.vue, a file whose root carries a class of its own), so a
// request that names a component the snapshot lacks is still scoped to it. The code's list comes from the shared
// pairing (component-pairing.mjs), so a file paired with a Figma component, or proposed for one, is not in it; one the
// snapshot has under its own name (HbBadge.vue for Figma's badge, Button.jsx for button) is not named twice either.
export function withCodeNames(figmaNames, code) {
  const sq = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
  let found = [];
  try { found = code(); } catch { /* no code to read */ }
  const own = found.filter((k) => !figmaNames.some((f) => sq(k.name).endsWith(sq(f)) || sq(k.cls ?? '') === sq(f) || sq(k.cls ?? '').endsWith(sq(f))));
  return [...figmaNames, ...new Set(own.map((k) => k.name))];
}

// The colours each Figma component paints with no variable bound: { tag: ['Tone=Positive #d6f5e3, #136c3a'] }.
export function rawColoursOf(components = {}) {
  const out = {};
  const hexes = (colors) => Object.values(colors ?? {}).filter((c) => c?.hex && !c.token).map((c) => c.hex.toLowerCase());
  for (const [name, c] of Object.entries(components)) {
    const list = [];
    if (hexes(c?.colors).length) list.push(`${hexes(c.colors).join(', ')}`);
    for (const [vk, v] of Object.entries(c?.variants ?? {})) if (hexes(v?.colors).length) list.push(`${vk} ${hexes(v.colors).join(', ')}`);
    if (list.length) out[name] = list;
  }
  return out;
}

// The project's UI files (pages, screens, components), so a request that names a page by its name ("the gallery
// page") is told which file that is. Bounded: the first 400, skipping dependencies, builds and the engine's own files.
const UI_FILE = /\.(html?|jsx|tsx|vue|svelte|astro)$/i;
const NOT_UI_DIR = /^(node_modules|\.git|dist|build|out|coverage|\.next|\.design-system-engine-out|\.claude|contracts|figma-mcp)$/;
export function uiFiles(ROOT, limit = 400) {
  const out = [];
  const walk = (dir) => {
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (out.length >= limit) return;
      if (e.isDirectory()) { if (!NOT_UI_DIR.test(e.name) && !isTestFolder(e.name)) walk(join(dir, e.name)); }
      else if (UI_FILE.test(e.name) && !isTestFile(join(dir, e.name)) && !isStoryFile(join(dir, e.name))) out.push(relative(ROOT, join(dir, e.name)).split('\\').join('/'));
    }
  };
  for (const root of codeRoots(ROOT)) walk(root);
  return out.sort();
}

// The UI files whose path names a word of the request ("gallery" → apps/gallery/ui.html). Words that name a component,
// or say nothing about a place (page, screen, button…), do not count.
// The colours a request names, by look or meaning, in English or Portuguese, as the query's own words.
const COLOUR_WORDS = { green: 'green', verde: 'green', red: 'red', vermelho: 'red', vermelha: 'red', blue: 'blue', azul: 'blue', yellow: 'yellow', amarelo: 'yellow', amarela: 'yellow', orange: 'orange', laranja: 'orange', purple: 'purple', roxo: 'purple', roxa: 'purple', pink: 'pink', rosa: 'pink', grey: 'grey', gray: 'grey', cinzento: 'grey', cinza: 'grey', success: 'success', sucesso: 'success', error: 'error', erro: 'error', danger: 'danger', warning: 'warning', aviso: 'warning' };
export const colourWords = (t) => [...new Set((String(t).toLowerCase().match(/[a-zà-ú]+/g) ?? []).map((w) => COLOUR_WORDS[w]).filter(Boolean))];
const PLACE_STOP = new Set(['page', 'pages', 'screen', 'screens', 'view', 'file', 'component', 'components', 'next', 'small', 'large', 'green', 'blue', 'with', 'from', 'that', 'this', 'there', 'where', 'add', 'make', 'build', 'create', 'show', 'index', 'main', 'app', 'apps', 'src', 'pagina', 'tela']);
export function pagesNamed(text, pages = [], components = []) {
  const comp = new Set(components.flatMap((c) => [c.toLowerCase(), ...c.split(/(?=[A-Z])|[-_ ]/).map((x) => x.toLowerCase())]));
  const words = new Set((String(text).toLowerCase().match(/[a-zà-ú][a-zà-ú0-9]{3,}/g) ?? []).filter((w) => !PLACE_STOP.has(w) && !comp.has(w)));
  if (!words.size) return [];
  const hits = pages.map((p) => ({ p, n: p.toLowerCase().split(/[/._-]+/).filter((seg) => words.has(seg)).length })).filter((h) => h.n > 0);
  const best = Math.max(0, ...hits.map((h) => h.n));
  return hits.filter((h) => h.n === best).map((h) => h.p).slice(0, 3);
}

// A component named in the request: its name as written in the snapshot, or split at camel case, hyphens and
// underscores ("statusBar" is also "status bar" and "status-bar").
export function namedComponents(text, components = []) {
  const t = ` ${String(text).toLowerCase()} `;
  const found = [];
  for (const name of components) {
    const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').toLowerCase().trim();
    const forms = new Set([name.toLowerCase(), words, words.replace(/ /g, '-'), words.replace(/ /g, '')]);
    if ([...forms].some((f) => f && new RegExp(`[^a-z0-9]${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?[^a-z0-9]`).test(t))) found.push(name);
  }
  return found;
}

// A component the request names loosely, when no name matched as written: its words in another order ("the primary
// button" is buttonPrimary), or one word that is part of the names ("the button" in a system of buttonPrimary,
// buttonSecondary and iconButton). One component is taken. When the word fits several, a plural takes them all
// ("the buttons") and a singular one is asked about (`ask: true`), so a request about one component never checks the
// whole library in its place. Words that name an aspect of the check rather than a thing (text, icon, state) never do.
const nameWords = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').toLowerCase().trim().split(/\s+/).filter(Boolean);
const orders = (w) => w.length < 2 ? [w] : w.flatMap((x, i) => orders([...w.slice(0, i), ...w.slice(i + 1)]).map((rest) => [x, ...rest]));
const LOOSE_STOP = new Set(['text', 'texts', 'icon', 'icons', 'state', 'states', 'prop', 'props', 'token', 'tokens', 'mode', 'modes', 'colour', 'colours', 'color', 'colors', 'size', 'sizes', 'page', 'pages', 'screen', 'screens', 'system', 'library', 'design', 'style', 'guide', 'code', 'figma', 'component', 'components', 'file', 'files', 'value', 'values', 'variable', 'variables', 'contrast', 'spacing', 'radius', 'motion', 'shadow', 'shadows', 'border', 'borders', 'whole', 'entire', 'same', 'other', 'first', 'last', 'new', 'default', 'base', 'main']);
const LOOSE_SPOT = /(?:^|[^a-z0-9])(?:the|a|an|our|this|that|my|each|every|all(?: the)?|of|on|for|in)\s+([a-z][a-z0-9]{2,})(?=['’]s?\b|\s*(?:[.,;:!?)]|$|\s(?:component|components|and|in|on|for|against|with|to|from|please|now|only|again|too|padding|paddings|radius|height|width|size|sizes|colou?rs?|borders?|labels?|states?|hover|focus|contrast|spacing|gaps?|accessibility|props?|tokens?|variants?|markup|structure)\b))/g;
export function looseComponents(text, components = [], { anywhere = false } = {}) {
  const t = ` ${String(text ?? '').toLowerCase()} `;
  const reordered = components.filter((name) => {
    const w = nameWords(name);
    return w.length > 1 && w.length < 4 && orders(w).some((o) => new RegExp(`[^a-z0-9]${o.join('[\\s-]+')}s?[^a-z0-9]`).test(t));
  });
  if (reordered.length) return { names: reordered, ask: false };
  for (const m of anywhere ? t.matchAll(/(?<![a-z0-9])([a-z][a-z0-9]{2,})(?![a-z0-9])/g) : t.matchAll(LOOSE_SPOT)) {
    const said = m[1];
    for (const w of [said, ...(said.endsWith('s') ? [said.slice(0, -1)] : [])]) {
      if (LOOSE_STOP.has(w) || LOOSE_STOP.has(said)) continue;
      const fits = components.filter((name) => nameWords(name).includes(w));
      if (!fits.length) continue;
      return { names: fits, ask: fits.length > 1 && w === said };
    }
  }
  return { names: [], ask: false };
}
// What a request names to work on: its components (as written, else loosely), the screens its words name and the files
// it gives by path. An edit is held to these (request-scope.mjs).
const FILE_SAID = /(?<![\w@/.-])((?:[\w.-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:css|scss|sass|less|js|jsx|mjs|cjs|ts|tsx|vue|svelte|astro|html?))(?![\w-])/gi;
export function requestNames(text, { components = [], pages = [] } = {}) {
  const t = String(text ?? '');
  const named = namedComponents(t, components);
  return {
    components: named.length ? named : looseComponents(t, components).names,
    pages: pagesNamed(t, pages, components),
    files: [...new Set([...t.matchAll(FILE_SAID)].map((m) => m[1]))],
  };
}
const orList = (names) => names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0];

const NOT_COMPONENT = /^(GitHub|GitLab|JavaScript|TypeScript|FigJam|YouTube|LinkedIn|iPhone|iPad|macOS|iOS|DevTools|PostCSS|ESLint|NodeJS|VSCode|WordPress|PowerPoint|OpenAI|PayPal|WhatsApp|McDonald)$/i;
export function guessedComponents(text) {
  const t = String(text ?? '');
  const camel = [...t.matchAll(/(?<![\w./-])([a-z][a-z0-9]*[A-Z][A-Za-z0-9]*|[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*)(?![\w./-])/g)].map((m) => m[1]).filter((w) => !NOT_COMPONENT.test(w) && !/[A-Z]{2}/.test(w));
  const said = [...t.matchAll(/\b(?:the|a|o|a componente|o componente)\s+([a-z][\w-]{2,})\s+(?:component|componente)\b/gi)].map((m) => m[1]).filter((w) => !/^(whole|entire|same|new|other|first|last|right|wrong)$/i.test(w));
  return [...new Set([...camel, ...said])].slice(0, 3);
}

// A request about the engine itself, never a design system: "new ideas for the engine", "a bug in the engine", "the
// engine's own code", "ideias para o motor". "Run the engine on the chip" names the engine as the tool and is not one.
const ENGINE_ITSELF = /\b(?:ideas?|suggestions?|feature requests?|improvements?|proposals?|feedback|bugs?|faults?|ideias?|sugest(?:ão|ões|oes|ao)|melhorias?|propostas?|erros?)\b[^.\n]{0,40}?\b(?:for|to|in|on|about|into|para|no|ao|do|sobre)\s+(?:the |this |our |o |este |nosso )?(?:engine|motor)\b(?![-\w])|\bthe engine(?:'s)? (?:itself|own (?:code|guide|repo\w*)|source code)\b|\b(?:improve|extend|change) the engine\b|\bo (?:próprio )?motor em si\b/i;
// A question about what the engine itself checks or does ("does the engine flag near duplicates?", "is there a check
// for unused tokens", "o motor deteta cores parecidas?"): the engine named, or "it" or "you", asked whether it finds
// something; what it checks, asked outright; or whether there is a check for something. Never a request to check a
// thing ("can you check the button"), which names no such question.
const ENGINE_WHO = String.raw`(?:(?:the |this |your |o |este )?(?:engine|skill|tool|audit|parity check|motor)|rms-design-system-engine)`;
const FINDS = String.raw`(?:flag|check|detect|catch|find|spot|report|warn|cover|handle|notice|support|look for|lint)`;
const ACHA = String.raw`(?:sinaliza|verifica|deteta|detecta|apanha|encontra|cobre|avisa|suporta)`;
export const ENGINE_ASKS = new RegExp([
  String.raw`\b(?:does|do|can|could|will|would)\s+(?:${ENGINE_WHO}|it)\s+(?:(?:also|even|ever|already|currently|only|just)\s+)?${FINDS}`,
  String.raw`\bdo(?:es)?\s+you\s+(?:(?:also|even|ever|already)\s+)?${FINDS}`,
  String.raw`\b(?:what|which)\b[^.?\n]{0,30}\b(?:does|do|can|will)\s+(?:${ENGINE_WHO}|it)\s+(?:check|do|cover|run|flag|find|look for|catch|detect|hold)\b`,
  String.raw`\b(?:what|which)\s+(?:checks?|gates?)\b[^.?\n]{0,30}\b${ENGINE_WHO}\b`,
  String.raw`\b(?:is there|are there|there is|there's|h[aá]|existe)\s+(?:(?:a|an|any|some|um|uma|algum|alguma)\s+)?(?:check|gate|verifica[çc][ãa]o)\b`,
  String.raw`\b(?:is|are)\b[^.?\n]{1,60}\b(?:checked|flagged|detected|caught)\b[^.?\n]{0,30}\?`,
  String.raw`\b${ENGINE_WHO}\s+(?:(?:tamb[eé]m|j[aá]|s[oó])\s+)?${ACHA}\b`,
  String.raw`\bo que (?:é que )?${ENGINE_WHO}\s+(?:verifica|faz|cobre)\b`,
].join('|'), 'i');
const QUESTION = /^\s*(how|why|what|where|when|which|can i|should i|is there|como|porqu[eê]|porque|o que|onde|quando|qual|quais|d[aá] para|posso)\b|\?\s*$/i;
const LINK = /https?:\/\/(?:[\w.-]*gitlab[\w.-]*|[\w.-]*notion\.(?:so|site))\/\S+/i;
const links = (t) => t.match(new RegExp(LINK.source, 'gi')) ?? [];
// The control center is the page the control center was: the features page renames it, and both names are answered,
// since people, their own notes and every doc written before say control center.
// A person never has to know the page's name (the owner's, 18 December 2026): a style guide, a storybook, a pattern
// library, the system's documentation site or its visual documentation, in English or Portuguese, is the control
// center, so no request for a page that shows the system ever ends in a second page built by hand beside it.
const CC_WORDS = String.raw`(?:style[\s-]?guides?|control ?cent(?:er|re)s?|story ?books?|pattern librar(?:y|ies)|(?:documentation|docs|design[\s-]system|ds|components?|tokens?) (?:site|website|portal|hub|pages?)|visual documentation|guias? de estilos?|centros? de control[eo]|(?:site|website|portal|p[aá]ginas?) (?:de |da |do |dos |das )?(?:documenta[çc][ãa]o|design[\s-]system|ds|componentes|tokens)|documenta[çc][ãa]o visual|biblioteca de padr[õo]es)`;
const CONTROL_CENTER = new RegExp(String.raw`\b${CC_WORDS}\b`, 'i');
// A request that names the control center gets the control center, accessibility named or not ("the accessibility of
// buttonPrimary in the control center"); one that asks to fix it, or how it works, does not build it.
const NOT_CONTROL_CENTER = /\bfix\b|\bcorrig|\breflow|\bhow (?:do|to|does)\b|\b(?:in|into|to|on|no|na|pro|pra) figma\b/i;
// The control center shared with the team, rebuilt on every push: the CI job that publishes it is written.
const PUBLISH_CONTROL_CENTER = new RegExp(String.raw`\b(?:publish|share|host|deploy|put)\w*\b[^.\n]{0,40}\b${CC_WORDS}\b|\b${CC_WORDS}\b[^.\n]{0,40}\b(?:online|link|url|the (?:whole )?team|everyone|pages|published|shared)\b|\b(?:publica|partilha|compartilha)\w*\b[^.\n]{0,30}\b${CC_WORDS}\b`, 'i');
// The stylesheets a product loads its token values from, taken again into the one local file every value is measured
// against ("take the hosted token stylesheets again", "the token css is missing"): nothing else can be compared until
// they are there, so this comes before any check.
const HOSTED_TOKEN_CSS = /\btokens\.hosted\.css\b|\b(?:hosted|hospedad\w+)\b[^.\n]{0,24}\b(?:tokens?|stylesheets?|css|folhas?)\b|\b(?:tokens?|stylesheets?|folha de tokens)\b[^.\n]{0,24}\b(?:hosted|hospedad\w+)\b|\btokens?\s+(?:css|stylesheet|folha)\b[^.\n]{0,24}\b(?:missing|gone|lost|disappear\w*|desapareceu|em falta|n[ãa]o existe)\b/i;
// The control center kept up to date by itself, on every change ("update the control center automatically", "keep it up to
// date on every change"): a round now, since nothing does it by itself - which is the answer either way, asked to start or to stop.
const WATCH_CONTROL_CENTER = (() => { const CC = String.raw`\b${CC_WORDS}\b`, AUTO = String.raw`\b(?:automatic\w*|by itself|on (?:every|each|any) change|every ?time|whenever|up to date|watch\w*)\b`; return new RegExp(`${CC}[^.\\n]{0,60}${AUTO}|${AUTO}[^.\\n]{0,60}${CC}|${CC}[^.\\n]{0,60}\\b(?:autom[aá]tic\\w*|sozinho|sempre que)\\b|\\b(?:autom[aá]tic\\w*|sempre que)\\b[^.\\n]{0,60}${CC}`, 'i'); })();
// A page of Figma's community counts too: it is no file, and the command it reaches says so before it runs (figma-link.mjs).
const FIGMA_URL = /https?:\/\/(?:www\.)?figma\.com\/(?:design|file|community\/file)\/[\w-]+\S*/i;
export const STEP_LIST = /(^|\s)1[.)]\s[\s\S]*\s2[.)]\s/;

// Each rule: [recipe, test, what to run, a note]. First match wins; the order is part of the contract (tested).
// A link to one screen in Figma, asked to be built from or asked about first: whether it can be is said before any code
// (screen-ready.mjs). The link is taken out before the words are read, since its own path says "design".
const SCREEN_WORD = /\b(screens?|pages?|frames?|designs?|views?|mock-?ups?|telas?|ecr[aã]s?|p[aá]ginas?|desenhos?)(?![\wÀ-ÿ])/i;
const BUILD_READY = /\b(ready|good enough|clear enough|pront[oa])\b[^.\n]{0,40}\b(build\w*|code|coded|implement\w*|agents?|constru\w*|implementa\w*)\b|\bcan\s+(an?\s+|the\s+|my\s+)?(agents?|ai|claude|cursor|codex|we|i|you)\b[^.\n]{0,30}\b(build|code|implement)\b|\b(before|antes)\b[^.\n]{0,30}\b(build\w*|cod(e|ing)|implement\w*|constru\w*)\b/i;
const ANOTHER_ASK = /\b(accessib\w*|a11y|acessib\w*|compare|matches|components?|componentes?|library|biblioteca|control cent(er|re)|specs?|docs?|documentation)\b/i;
const screenToBuild = (t) => { if (!FIGMA_URL.test(t) || !/node-id=/i.test(t)) return false; const said = t.replace(new RegExp(FIGMA_URL.source, 'gi'), ' '); return !ANOTHER_ASK.test(said) && !TEMPLATE_FRAMES.test(said) && !PROTOTYPE.test(said) && (BUILD_READY.test(said) || SCREEN_WORD.test(said) && (TO_CODE.test(said) || BUILD_VERB.test(said))); };
const BUILD_VERB = /\b(build|create|implement|generate|code|constr[oó]i\w*|cria\w*|implementa\w*|gera\w*)\b/i;
const TO_CODE = /\b(turn|convert|transforma\w*|converte\w*)\b[\s\S]{0,60}\b(into|in|em)\s+(real\s+)?(code|components?|c[oó]digo|componentes)\b/i;
// A prototype ("prototype a settings page", "mock up a checkout with our components"): made only of the system's
// components, checked and drawn by the engine; what the system lacks is listed, never invented.
export const PROTOTYPE = /\b(prototyp\w*|mock[\s-]?ups?|wireframes?|prot[oó]tipos?|maquet\w*)\b/i;
// A screen asked for without the word: "design the home page a customer sees", "preciso de um ecrã para ver as faturas".
// Wanted, designed or drawn, never added to or built (that is the product's own code), and never a page of the engine's.
const SCREEN = String.raw`(?:screens?|(?:home|landing|web)?\s?-?pages?|dashboards?|ecr[ãa]s?|telas?|p[áa]ginas?|pain[ée]l|pain[ée]is|pantallas?)(?![\p{L}\p{N}])`;
const SCREEN_ASKED = new RegExp([
  String.raw`(?<![\p{L}\p{N}])(?:design|sketch|draw|desenha\p{L}*|esbo[çc]a\p{L}*|imagina\p{L}*)\s+(?:me\s+|us\s+|-?me\s+)?(?:an?|the|some|two|three|um|uma|o|a|os|as|una?)\s+(?:[\p{L}\p{N}'-]+\s+){0,4}?${SCREEN}`,
  String.raw`(?<![\p{L}\p{N}])(?:needs?|wants?|would like|'d like|show me|preciso|precisamos|quero|queremos|queria|gostava|necesito|quiero)\s+(?:to (?:see|have)\s+|de\s+|ver\s+|ter\s+)?(?:an?|um|uma|una?)\s+(?:[\p{L}\p{N}'-]+\s+){0,4}?${SCREEN}`,
  String.raw`(?<![\p{L}\p{N}])(?:faz|faça|fa[çc]am?|hazme|haz)(?:-me)?\s+(?:um|uma|una?)\s+(?:[\p{L}\p{N}'-]+\s+){0,3}?${SCREEN}`,
].join('|'), 'iu');
const NOT_A_SCREEN = /\b(control cent(er|re)|style guide|storybook|audit|report|docs?|documentation|tokens?|relat[oó]rio|documenta[çc][ãa]o|centro de controlo)\b/i;
export const asksAScreen = (t) => SCREEN_ASKED.test(t) && !NOT_A_SCREEN.test(SCREEN_ASKED.exec(t)[0]);
// "The screen a support agent uses", "o ecrã de detalhe de uma encomenda": one that is described, not one that exists
// already, so never where a component is named (the screen that uses Button is looked up).
const SCREEN_TOLD = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:needs?|wants?|would like|'d like|preciso|precisamos|quero|queremos|queria|gostava|necesito|quiero)\s+(?:to (?:see|have)\s+|de\s+|ver\s+|ter\s+)?(?:the|d?[oa]|el|la)\s+${SCREEN}\s+(?:an?|where|for|in which|um|uma|de|do|da|onde|em que|que um|que uma|para|en la que|donde)(?![\p{L}\p{N}])`, 'iu');
export const tellsAScreen = (t, named = []) => { const m = SCREEN_TOLD.exec(t); if (!m || NOT_A_SCREEN.test(m[0])) return false; const near = t.slice(m.index + m[0].length).slice(0, 24).toLowerCase(); return !named.some((n) => near.includes(String(n?.name ?? n).toLowerCase())); };
// The prototypes' gaps sent to Figma as the design team's to do list ("send the gaps to Figma", "manda as lacunas pro
// Figma"): the same engine-written script, after the same yes.
export const FIGMA_GAPS = /\b(gaps?|lacunas?|to[\s-]?do( list)?|backlog|what the system lacks|o que (o sistema )?falta)\b[^.\n]{0,40}\b(to|in|into|on|no|na|pro|pra|para o)\s+figma\b/i;
export const FIGMA_EDITS = /\b(update|align|sync|bring|make|annotat\w*|atualiz\w*|alinh\w*|sincroniz\w*|p[oõ]e)\b[^.\n]{0,20}\bfigma\b[^.\n]{0,60}\b(code|c[oó]digo)\b|\bfigma\b[^.\n]{0,30}\b(match(es)?|in line with|up to date with|aligned with|igual ao|alinhado com)\s+(the\s+|o\s+)?(code|c[oó]digo)\b|\b(add|write|put|set|acrescent\w*|adicion\w*|p[oõ]e|coloca\w*)\b[^.\n]{0,30}\b(the\s+|os?\s+|as?\s+)?(roles?|pap[eé]is|annotations?|anota[çc][õo]es)\b[^.\n]{0,20}\b(in|to|into|no|na|ao)\s+figma\b|\b(pin|add|write|put|send|mark|marca\w*|p[oõ]e|coloca\w*|manda\w*)\b[^.\n]{0,40}\b(accessibility|a11y|acessibilidade)\b[^.\n]{0,40}\b(in|to|into|on|no|na|pro|pra|ao)\s+figma\b|--figma-edits/i;
// What the engine knows written into Figma, by its kind ("write the spec pages into Figma", "put the descriptions in
// Figma", "the token values the code changed, into Figma", "link each component to its code in Dev Mode").
export const FIGMA_DOCS = /\b(write|put|draw|add|send|push|copy|sync|update|escrev\w*|p[oõ]e|coloca\w*|desenh\w*|manda\w*|atualiz\w*)\b[^.\n]{0,60}\b(spec pages?|spec frames?|descriptions?|descri[çc][õo]es|token values?|values? the code changed|code syntax)\b[^.\n]{0,60}\b(in|to|into|on|no|na|pro|pra|para o)\s+figma\b|\blink\w*\b[^.\n]{0,60}\b(in|into|to|no|na)\s+dev\s?mode\b/i;
// A Figma write taken back ("take back the last change in Figma", "desfaz a mudança no Figma"): the way back the hooks
// wrote beside it, shown, and run after a yes.
export const FIGMA_UNDO = /\b(take\s+(it\s+|that\s+)?back|undo|revert|roll\s?back|put\s+(it\s+)?back|desfaz\w*|revert\w*|volta\w*\s+atr[aá]s)\b[^.\n]{0,60}\b(in|on|no|na|to|from|do)\s+figma\b|\bfigma\b[^.\n]{0,40}\b(take\s+back|undo|revert|roll\s?back|desfaz\w*)\b/i;
// Each kind of change a request names (figma-edits.mjs EDIT_KINDS): the run lists only those, each a yes of its own.
const FIGMA_KIND_SAID = [
  ['spec-pages', /\bspec (pages?|frames?)\b|p[aá]ginas? de spec/i], ['descriptions', /\bdescriptions?\b|descri[çc][õo]es/i],
  ['tokens', /\btoken values?\b|\btokens?\b|\bvariables?\b|vari[aá]ve(l|is)/i], ['dev-mode', /\bdev\s?mode\b|\bcode syntax\b/i],
  ['accessibility-review', /\bpin\w*\b|\bon (the|my|our) screens\b/i], ['accessibility-specs', /\baccessibility specs?\b|specs? de acessibilidade/i],
  ['roles', /\broles?\b|pap[eé]is/i], ['renames', /\brenam\w*\b|renome\w*/i], ['to-do', /\bto[\s-]?do\b|\bgaps?\b|lacunas?/i],
];
export const figmaKindsSaid = (t) => FIGMA_KIND_SAID.filter(([, re]) => re.test(t)).map(([k]) => k);
// The person says they checked a criterion only a person can judge: "badge 1.3.3 is checked", "I checked 2.4.6 on
// the input", "verifiquei o 1.4.5 do badge".
const CHECKED_SAYS = /\b(is|are|was|were)\s+checked\b|\b(i|we)\s+(have\s+|'ve\s+)?(checked|verified|confirmed|reviewed)\b|\bmark\w*\b[\s\S]{0,60}\b(checked|done)\b|\b(verifiquei|conferi|chequei|est[áa] verificad)/i;
const SC = /\b[1-4]\.\d{1,2}\.\d{1,2}\b/;
// What a person says they checked a criterion with ("in Chrome with VoiceOver", "with NVDA", "com o VoiceOver"):
// the browser and the screen reader, in their words, kept on the record (--with). A criterion read out loud is only
// checked for the pair that read it.
const CHECKED_WITH = /\b(with|in|using|no|na|com(?:\s+o|\s+a)?)\s+((?:[A-Z][\w.]*|\d+)(?:[\s,+·/&-]+(?:and\s+|e\s+|with\s+|in\s+)?(?:[A-Z][\w.]*|\d+)){0,5})/;
// The team decided to keep a difference ("keep the chip's 28px height, it is on purpose", "mantém o raio, é
// intencional"): recorded with --keep and the person's reason, never as debt.
// Two tokens that hold one value and are two decisions ("keep --gap-s and --font-size-s apart", "they are not the same
// decision", "não é o mesmo token"): recorded with --apart and the person's reason, so no merge is offered again.
export const APART_SAYS = /\b(keep|kept|keeping|hold|leave|mant[eé]m|manter|mantemos|deixa\w*)\b[^.\n]{0,80}\b(apart|separate\w*|independent\w*|separad[oa]s?|independentes?)\b|\b(not|never|n[ãa]o)\b[^.\n]{0,24}\b(merge\w*|the same (decision|token|variable|thing)|one token|o mesmo (token|valor|decis[ãa]o))\b/i;
// The two tokens a request names: CSS variables (--gap-s) or Figma paths (gap/s), the first two, each once.
export const tokenNamesIn = (t) => [...new Set([...String(t).matchAll(/(--[a-z][\w-]*|\b[a-z][\w-]*(?:\/[\w-]+)+)/gi)].map((m) => m[1]))].slice(0, 2);
export const KEEP_SAYS = /\b(keep|kept|keeping)\b[^.\n]{0,60}\b(differences?|on purpose|intentional\w*|deliberate\w*|as (it|they) (is|are))\b|\b(on purpose|intentional(ly)?|deliberately|by design)\b|\b(mant[eé]m|manter|mantemos|mantenha|de prop[oó]sito|intencional\w*)\b/i;
// The reason the person gives, in their words: what follows "because", "since", "porque".
const KEEP_WHY = /\b(because|since|porque|pois|j[aá] que)\b\s+([^.!?\n]{4,200})/i;
// A decision the team made, with what it ruled out ("record that the tile has no large size, we ruled out a size per
// page because no screen needs it", "descartamos o tamanho grande"): written on its page in the intent layer.
// "why is this value what it is?", "find the reasons we never wrote down", "porque é que este token é assim?"
const REASONS_IN_HISTORY = /\b(reasons?|why)\b[\s\S]{0,40}\b(history|hist[oó]ric\w*|commits?|pull requests?|figma comments?)\b|\b(history|commits?)\b[\s\S]{0,30}\breasons?\b|\bwhy (is|are|does|do)\b[\s\S]{0,40}\b(this |that |the )?(value|token|--[\w-]+)\b|\bporqu[eê]\b[\s\S]{0,40}\b(valor|token|--[\w-]+)\b|\brazões?\b[\s\S]{0,30}\bhist[oó]ric\w*/i;
const DECISION_SAYS = /\bruled? out\b|\b(record|log|write down|note down)\b[^.\n]{0,40}\b(decision|decided)\b|\bwe decided\b|\bdecis[ãa]o\b|\bdecidimos\b|\bdescart(amos|ado|ada)\b/i;
// A correction a person makes to what an agent made, kept as a lesson ("remember this lesson: the agent put a clock
// inside a tile, because a tile holds one action", "don't do that again"), or the lessons asked for ("show the
// lessons"). Recorded with --lesson and the person's reason, then proposed as the strongest guard that holds it.
const LESSON_SAYS = /\b(remember|keep|record|note|save|log|teach|learn\w*|show|list|what|which)\b[^.\n]{0,25}\blessons?\b|\blessons?\s*:|\b(learn(ed|t)? from (this|that|it)|don'?t do (this|that|it) again|never do (this|that|it) again|(remember|note) (this|that) (correction|mistake))\b|\b(guarda|regista|lembra|mostra|lista)\w*\b[^.\n]{0,25}\bli[çc](ão|ões)\b|\bn[ãa]o fa[çc]as? (isso|isto) (de novo|outra vez)\b/i;
const LESSON_LIST = /^\s*(show|list|what are|which are|see|mostra|lista|quais)\b[^.\n]{0,30}\blessons?\b|\blessons?\b[^.\n]{0,20}\b(so far|learned|we have|there are)\b|\bli[çc][õo]es\b[^.\n]{0,20}\b(aprendidas|que temos)\b/i;
// A part named by the team ("the row is a part of the tile list, it is never used on its own", "X is its own
// component"): recorded with --part on its root's page.
const PART_SAYS = /\b(is|are)\s+(a\s+)?parts?\s+of\b|\bnever (used|placed) on its own\b|\bits own component\b|\b(é|faz)\s+parte\s+d[eoa]\b/i;
const RULED_OUT = /\b(?:ruled? out|descartamos)\s+(.+?)(?=\s+(?:because|since|porque|pois)\b|[.;!?\n]|$)/i;
// A Figma link given to use from now on (a branch of the file, or another file): only the file key changes.
// The frames a team's pages are built from, named by a link ("use these Figma frames as our page templates <link>"):
// --templates-from keeps each frame that places a component as a template.
const TEMPLATE_FRAMES = /\b(page\s+)?templates?\b|\bmodelos?\s+de\s+p[aá]gina\b|\btemplates?\s+de\s+p[aá]gina\b/i;
const USE_FIGMA_FILE = /\b(use|using|switch\w*|point\w*|scan\w*|read\w*|change\w*|move\w*|instead|branch\w*|usa\w*|muda\w*|troca\w*|l[eê]r?)\b/i;
const FIGMA_BRANCH = /\bfigma\b[\s\S]{0,30}\b(branch|ramo)\b|\b(branch|ramo)\b[\s\S]{0,30}\bfigma\b/i;
// The team's guidance rated for what agents can take from it; the extraction test only when they ask for it.
const RATE_GUIDANCE = /\b(rate|grade|score|classif\w*|evaluate|assess|review|avalia\w*|classifica\w*)\b[\s\S]{0,60}\b(guidance|guidelines?|documentation|docs|intent|diretrizes|documenta[çc][ãa]o)\b|\b(guidance|guidelines?|documentation|docs)\b[\s\S]{0,40}\b(for|para)\s+(agents?|ai|llms?|agentes)\b/i;
// The product's screens judged by a model ("judge the screens from Figma with a model"): --judge-pages, which spends the
// person's model tokens, so only when they ask for it by name.
const JUDGE_PAGES = /\bjudg\w*\b[^.\n]{0,60}\b(pages?|screens?|showroom)\b|\b(pages?|screens?|showroom)\b[^.\n]{0,40}\bjudg\w*|\bjulg\w*\b[^.\n]{0,60}\b(p[aá]ginas?|ecr[ãa]s?|telas?|showroom)\b/i;
const EXTRACT_ASKED = /\bextract\w*|\bwith a model\b|\bmodel test\b|\bteste?\b[\s\S]{0,20}\bmodelo\b/i;
// The wordings a person settles (a heading, an error message, a link's words) pre-sorted by a model: --judge-a11y,
// which spends the person's model tokens, so only when they ask for it. Asked for by the words themselves ("which
// headings should someone look at"), never by the word accessibility alone, which is the check.
const JUDGE_WORDS = /\b(judge|read|sort|pre-?sort|list|check|review|look at)\w*\b[^.\n]{0,60}\b(wordings?|words|headings?|labels?|error messages?|link text)\b|\b(wordings?|headings?|labels?|error messages?|link text)\b[^.\n]{0,60}\b(judg\w*|pre-?sort\w*|look at|worth (a )?look|go through)\b|\b(palavras|t[ií]tulos|r[óo]tulos|mensagens de erro)\b[^.\n]{0,40}\b(julg\w*|rever|ordena\w*)\b/i;
// What a real screen reader says on the components ("listen to our components with VoiceOver"): --hear, which starts
// the reader aloud and opens a browser window, so only when a reader is named or listening is asked for.
const HEAR = /\b(listen|hear|heard|drive|run|use|test|check|try)\w*\b[^.\n]{0,60}\b(voice ?over|nvda|(a |real |actual )?screen ?readers?)\b|\bwhat (do(es)?|would) (voice ?over|nvda|(a |the )?screen ?readers?) (actually )?(say|announce)|\b(ou[çv]\w*|escut\w*)\b[^.\n]{0,40}\b(voice ?over|nvda|leitor(es)? de ecr[ãa])\b/i;
// The team's intent layer, named with "intent layer" and where it is: its link (a GitLab project on any host, a GitHub
// repository) or a folder of the project.
const INTENT_LAYER = /\bintent[- ]layer\b|\bcamada de inten[çc][ãa]o\b/i;
const FOLDER_SAID = /\b(folder|directory|pasta|diret[óo]rio)\b|(^|\s)\.{0,2}\/?[\w-]+\/[\w./-]*(?=\s|$)/i;
// The folder named: a path (docs/intent, ./docs), "the docs folder", or "folder docs". → its path, or null
const folderNamed = (t) => {
  const path = /(?:^|\s)(\.{0,2}\/?[\w-]+\/[\w./-]*?)[.,;:!?]?(?=\s|$)/.exec(t)?.[1];
  if (path) return path;
  const the = /\b([\w.-]+)\s+(?:folder|directory)\b/i.exec(t)?.[1];
  if (the && !/^(the|a|an|this|that|our|my|its|their|in|of)$/i.test(the)) return the;
  return /\b(?:folder|directory|pasta|diret[óo]rio)\s+(?:called\s+|named\s+)?[`'"]?([\w./-]+)/i.exec(t)?.[1] ?? null;
};
const ANY_LINK = /https?:\/\/[^\s)>\]]+/i;
// A Figma library's own guideline files ("the guidelines in our Figma library", "read Figma's library guidelines"):
// read, never written, here (doc-source-figma.mjs). Writing to them is another request.
const FIGMA_GUIDELINES = /\b(guidelines?|guideline files?)\b[^.\n]{0,40}\b(in|from|of|inside)\s+(?:(?:our|the|its|their|this|that)\s+)?figma\b|\bfigma(?:'s)?\s+(?:library\s+)?guidelines?\b|\b(diretrizes|guidelines)\b[^.\n]{0,30}\b(no|do|da)\s+figma\b/i;
const WRITE_TO = /\b(write|update|add|push|send|sync|change|edit|escrev\w*|atualiz\w*)\b[^.\n]{0,40}\b(to|into|in|para|no)\s+(?:(?:our|the|its)\s+)?figma\b/i;
// How the system builds a component in Figma (its construction grammar): before building from Figma, which a request
// naming components and Figma would otherwise reach.
// How the system is doing, from what the engine already read ("how healthy is our design system?", "run a health
// check", "inspect our design system", "como está a saúde do design system?"): --health, an answer per question with
// the evidence under it.
// The mistakes that look right, for agents ("which mistakes should our docs warn agents about?", "what common mistakes
// are missing from our guidelines?"): --mistakes.
const MISTAKES = /\b(common )?mistakes?\b[\s\S]{0,60}\b(agents?|docs?|documentation|guidelines?|intent|pages?|missing|warn|write)\b|\bwhat (?:mistakes|errors) (?:should|do|does)\b|\berros? comuns\b/i;
// Proposals drafted from how the system is used ("what do our products keep working around?", "draft proposals
// from the overrides", "o que é que os produtos contornam?"): --proposals. A decision on one is --proposal <id>.
const PROPOSALS = /\bpropos\w*\b[\s\S]{0,60}\b(overrid\w*|detach\w*|workarounds?|usage|how (?:the )?(?:system|products?) (?:is|are) used)\b|\b(?:products?|teams?)\b[\s\S]{0,30}\b(?:keep )?(?:working around|work around|override|detach)\b|\bcontorn\w*\b/i;
// Everything the products ask of the system, in one list ("what do our products need from the system?", "what should the
// system build next?", "o que é que os produtos pedem ao sistema?"): --needs. A decision on one is --need <id>.
const NEEDS = /\b(?:products?|teams?|everyone)\b[^.\n]{0,30}\b(?:needs?|asks?|asking|wants?|requests?|lacks?|miss(?:ing)?)\b[^.\n]{0,25}\b(?:of|from|in)\s+(?:the|our)\s+(?:design[\s-]?)?system\b|\bwhat should (?:the|our) (?:design[\s-]?)?system(?:'s team)? (?:build|add|do|make) next\b|\bneeds?\b[^.\n]{0,20}\b(?:most|several|many|more) products\b[^.\n]{0,15}\b(?:share|have|ask)|\bprodutos?\b[^.\n]{0,30}\b(?:pedem|pede|precisam?|necessitam?)\b[^.\n]{0,20}\bsistema\b/i;
// A product's own health ("how is shop doing?", "health report for the shop app", "product health for shop"):
// --health --product <name>, beside the system's. And a product's screens drawn from the system ("draw shop's screens
// from the system", "show the screens of shop with the system's components"): --product-screens <name>.
const PRODUCT_HEALTH = /\bhow(?: is|'s)\s+(?:the\s+)?([A-Za-z][\w-]*)\s+(?:app\s+|product\s+)?doing\b|\bhealth(?:\s+report)?\s+(?:of|for)\s+(?:the\s+)?([A-Za-z][\w-]*)\s+(?:app|product)\b|\bproduct\s+health\b[\s\S]{0,20}?\b(?:for|of)\s+(?:the\s+)?([A-Za-z][\w-]*)/i;
const PRODUCT_SCREENS = /\b(?:draw|show|redraw|rebuild)\b[\s\S]{0,30}?\b(?:([A-Za-z][\w-]*)'s\s+screens|screens\s+of\s+(?:the\s+)?([A-Za-z][\w-]*))\b/i;
const productOf = (re, t) => { const m = re.exec(t); return m ? m.slice(1).find(Boolean) ?? null : null; };
const HEALTH = /\bhow healthy\b|\bhealth[\s-]?(check|report|of)\b[\s\S]{0,60}\b(design[\s-]?system|system|sistema|ds)?|\b(design[\s-]?system|system|ds)(?:'s)? health\b|\bsa[úu]de\b[\s\S]{0,40}\b(design[\s-]?system|sistema)\b|\b(inspect\w*|inspe[çc][ãa]o|inspecionar|inspeciona)\b[\s\S]{0,60}\b(design[\s-]?system|system|sistema|report|relat[óo]rio)\b|\b(design[\s-]?system|system|sistema)\b[\s\S]{0,30}\b(inspection|inspe[çc][ãa]o)\b/i;
// What a product uses of the system on its running pages ("what does shop use of the system on its running pages?",
// "measure shop's live site", "o que o shop usa do sistema no site"): --running, the page beside its code.
const RUNNING = /\b(running|live|deployed|staging|production)\s+(pages?|site|app|product|environment)\b|\bon its (running|live) (pages?|site)\b|\b(p[áa]ginas?|site) (em produ[çc][ãa]o|ao vivo|publicad[oa]s?)\b/i;
// What it takes to bring a product onto the system ("make an adoption plan for shop", "how do we get shop onto the
// design system?", "plano de adoção para o shop"): --adoption-plan, steps that end on the check that says done.
const ADOPTION_PLAN = /\b(adoption|migration|migrate|onboarding)[\s-]?plan\b|\bplan\w*\b[\s\S]{0,40}\b(adopt\w*|migrat\w*|move|bring)\b[\s\S]{0,60}\b(onto|to|on)\b[\s\S]{0,20}\b(the )?(design[\s-]?system|system|ds)\b|\b(what (would|will|does) it (take|cost)|how (do|can|would|should) we (get|bring|move))\b[\s\S]{0,60}\b(onto|to|on)\b[\s\S]{0,20}\b(the )?(design[\s-]?system|system|ds)\b|\bplano de (ado[çc][ãa]o|migra[çc][ãa]o)\b/i;
const CONSTRUCTION = /\bconstruction (rules?|grammar)\b|\bgrammar\b|\bregras de constru[çc][ãa]o\b|\bgram[aá]tica\b|\bhow (do|does) (we|our [\w ]+?|the system|this system|it) (build|construct|name|structure)\b[\s\S]{0,40}\b(components?|layers?|propert\w+|variants?)\b|\bcomo (é que )?(constru[íi]mos|o sistema constr[oó]i|nomeamos)\b[\s\S]{0,40}\bcomponentes?\b/i;
// A component made to follow how the system builds (its construction): Figma renamed, through the engine's script.
const CONSTRUCTION_FIX = /\b(fix|correct|corrig\w*|consert\w*|repair)\b[\s\S]{0,60}\b(construction|constru[çc][ãa]o)\b|\bfigma-fix\b/i;
// A new component made in Figma, like one the system has ("make a tag like the chip in Figma"): its spec from the system's
// own variables, components and names, then the script the person says yes to.
const IN_FIGMA = /\b(in|no|na|into|em)\s+figma(?![-\w/.])/i;
const FIGMA_BUILD = /\b(build|create|make|design|draw|add|cria\w*|constr[oó]i\w*|desenha\w*|fa[zç]a?|adiciona\w*)\b[\s\S]{0,80}(\b(new|novo|nova)\b[\s\S]{0,30}\b(components?|componentes?)\b|\b(like|como|igual a|based on|baseado n[oa])\s+(the |an? |o |a )?([\w-]+))/i;
// Built like one of the system's components ("like the chip", or "a danger button like the secondary one" in a family
// with buttonSecondary), or a new component said as one; "like the L one" is an option of the component changed, not a
// component to build like.
const figmaBuild = (t, components = []) => { const m = t.match(FIGMA_BUILD); return !!m && (!!m[3] || components.some((c) => c.toLowerCase() === String(m[7] ?? '').toLowerCase()) || !!memberOf(m[7], t, components)); };
const FIGMA_CHANGE = /\b(add|rename|remove|delete|drop|bind|rebind|acrescent\w*|adicion\w*|renome\w*|remov\w*|apag\w*|tira\w*)\b/i;
// The starting files of the components still to build ("scaffold the components", "write the starting files from Figma").
const SCAFFOLD = /\bscaffold\w*|\bstart(?:ing|er)\s+(?:files?|code)\b|\besqueleto\w*|\bficheiros?\s+(?:de\s+)?partida\b/i;
const ISSUE_LINK = /https?:\/\/\S+\/-\/(issues|work_items)\/\d+/i;
// What a run already found ("what did the last audit find", "show me the summary again", "o que encontrou a última
// auditoria"): the last run's SUMMARY printed again (--summary), never a new run in its place. A run asked for again, a
// change to make from it, or what changed since it is not this: those run.
const PAST_RUN = /\b(?:last|latest|previous|most recent|prior|earlier)\s+(?:full\s+|parity\s+|accessibility\s+)?(?:audit|run|check|scan|report|results?|summary)\b|\bdid\s+(?:the|that|this|your|my|our)\s+(?:full\s+|parity\s+|accessibility\s+)?(?:audit|run|check|scan)\s+(?:find|say|show|report|flag|catch|turn up|return|give)\b|\b(?:the|that|this)\s+(?:audit|run|check|scan)\s+(?:you|we|i)\s+(?:just\s+)?(?:ran|did|made)\b|(?<![\p{L}])(?:[úu]ltima|anterior)\s+(?:auditoria|verifica[çc][ãa]o|corrida|execu[çc][ãa]o)\b|\b(?:auditoria|verifica[çc][ãa]o|corrida)\s+anterior\b/iu;
const SUMMARY_AGAIN = /\b(?:show|print|give|repeat|read|display|paste|send|see|mostra\w*|repete|d[aá]-?me|l[eê])\b[^.\n]{0,25}\b(?:the\s+|o\s+)?(?:audit'?s?\s+|run'?s?\s+)?(?:summary|resumo)\b/i;
const NOT_LAST_RESULT = new RegExp(String.raw`\b(?:fix|correct|repair|accept|keep|baseline|apply|update|refresh|re-?run|redo|compare|diff|since|changed|corrig\w*|consert\w*|aceit\w*|mant[eé]m|aplic\w*|atualiz\w*|compar\w*|desde|mudou)\b|\b(?:run|audit|check|scan|corre)\b[^.\n]{0,30}\b(?:again|de novo|outra vez)\b|\b${CC_WORDS}\b`, 'i');
const lastResult = (t) => (PAST_RUN.test(t) || SUMMARY_AGAIN.test(t)) && !NOT_LAST_RESULT.test(t);
// A UI an AI tool (or the agent itself) generated, to check against the system's components ("write the generated UI
// to ui.json and check it against the design system", "validate this AI-made screen"): --check-ui on that file, never
// an audit of the components it happens to name. Prototypes keep their own route.
const GENERATED_UI = /\bgenerated\s+(?:ui|screens?|pages?|layouts?|views?|markup|json|composition|component tree)\b|\b(?:ai|agent|model|llm|tool|generator)[- ](?:generated|written|made|built)\s+(?:ui|screens?|pages?|layouts?|views?|markup|json)\b|\b(?:ui|screens?|pages?|layouts?|views?)\b[^.\n]{0,25}\b(?:an?\s+|the\s+|my\s+|our\s+)?(?:ai|agent|model|llm|generator|ui generator|tool)\b[^.\n]{0,15}\b(?:generated|wrote|made|produced|built|returned)\b|\b(?:ui|ecr[ãa]|tela|p[aá]gina|interface)\s+gerad[ao]\b|\ba2ui\b|(?<![\w.-])[\w./-]*\b(?:ui|screen|page|layout|generated|a2ui)\b[\w.-]*\.json\b/i;
const CHECK_IT = /\b(?:check|validate|verify|lint|test|audit|review|confirm|against|conform\w*|verifica\w*|valida\w*|confer\w*|confirma\w*|contra)\b/i;
const generatedUi = (t) => GENERATED_UI.test(t) && CHECK_IT.test(t) && !PROTOTYPE.test(t);
const UI_FILE_SAID = /(?<![\w.-])((?:\.{1,2}\/|~\/|\/)?[\w.-]+(?:\/[\w.-]+)*\.(?:json|html?|jsx|tsx|vue|svelte))\b/i;
// Code Connect files drafted from the contracts ("draft the Code Connect files", "escreve os ficheiros de Code Connect"):
// one for each component that has none, in the engine's own folder. Checking the ones the project has is not this.
const CODE_CONNECT_DRAFT = /\b(draft|write|create|generate|make|scaffold|start|rascunh\w*|escrev\w*|cria\w*|gera\w*|fa[zç]\w*)\b[^.\n]{0,60}\bcode[\s-]?connect\b|\bcode[\s-]?connect\b[^.\n]{0,20}\b(drafts?|rascunhos?)\b|--code-connect-draft/i;
// What an agent reads, carried inside the package each release publishes ("put the agent files in our package", "pack
// llms.txt into each release", "leva os contratos em cada versão do pacote"), or the block that sends a product's agents
// to the release it has ("point Shop's agents at the release it installed"). Publishing the contracts to a repository,
// or publishing the package itself, is not this.
const AGENT_THINGS = String.raw`(?:agents?'?\s+(?:files?|folder|rules)|files?\s+(?:for|of|d[oe]s?)\s+(?:the\s+|our\s+)?agent\w*|ficheiros\s+d[oe]s?\s+agentes?|contracts?|contratos?|llms\.txt)`;
const AGENT_FILES = new RegExp(String.raw`\b(?:pack|put|ship|carry|include|bundle|add|inclu\w*|leva\w*|p[õo]e\w*|mete\w*|junta\w*)\b[^.\n]{0,40}\b${AGENT_THINGS}[^.\n]{0,40}\b(?:packages?|releases?|npm|pacotes?|vers(?:ão|ões|ao|oes))\b|--agent-files`, 'i');
const AGENT_FILES_PRODUCT = /\bpoint\s+(?:the\s+)?([A-Za-z][\w-]*)(?:'s)?\s+(?:app'?s?\s+|product'?s?\s+)?agents?\s+(?:at|to)\b[^.\n]{0,40}\b(?:release|version|package)\b|--agent-files\s+--product[\s=]+([\w-]+)/i;
// The tokens as a WordPress theme's files ("export the tokens to WordPress", "sync our theme.json with Figma", "exporta os
// tokens para o tema WordPress em ../acme-theme"): --wordpress, with the theme's folder when the request names one.
const WORDPRESS = /\bword\s?press\b|(?<![\w.-])theme\.json\b/i;   // not a theme the control center saved (<name>.theme.json)
const WORDPRESS_DO = /\b(export|write|make|generate|create|build|sync|synchroni[sz]e|update|compare|give|save|bring|turn|apply|overwrite|aplic\w*|exporta\w*|escrev\w*|gera\w*|cria\w*|sincroniza\w*|atualiza\w*|actualiza\w*|compara\w*|faz\w*|d[áa]-?me|guarda\w*|passa\w*|leva\w*)\b/i;
const wordpressAsked = (t) => WORDPRESS.test(t) && WORDPRESS_DO.test(t) && !/^\s*(how|why|what|como|porqu|o que)\b/i.test(t);
// The tokens straight out of a Figma file, in a format a team's own code reads ("export the tokens from Figma as SCSS",
// "give me our Figma variables in CSS and JSON", "exporta os tokens do Figma em scss"): --export-tokens, which needs no
// project. A WordPress theme keeps its own route (--wordpress), which adds the components' styles.
const EXPORT_DO = /\b(export|extract|get|give|pull|download|generate|convert|turn|output|dump|save|exporta\w*|extrai\w*|tira\w*|gera\w*|converte\w*|d[áa]-?me|guarda\w*|passa\w*)\b/i;
const EXPORT_WHAT = /\b(tokens?|variables?|vari[aá]ve(l|is))\b/i;
const EXPORT_AS = /\b(css|scss|sass|json|dtcg|w3c|style[\s-]?dictionary|tokens[\s-]?studio)\b/gi;
const FROM_FIGMA = /\b(from|out of|of|in|do|da|de|no)\s+(the\s+|our\s+|o\s+|nosso\s+)?figma\b|\bfigma\s+(tokens?|variables?|vari[aá]ve(l|is))\b|figma\.com\//i;
// The format the project's own files are in: "in our own format", "no nosso formato", "no mesmo formato".
const OWN_FORMAT = /\b(our|own|same|project'?s|existing)\s+(own\s+|token\s+)?(format|files?)\b|\b(nosso|próprio|proprio|mesmo)\s+(próprio\s+|proprio\s+)?formato\b|\bformato\s+(próprio|proprio|do\s+(sistema|projeto))\b/i;
export const exportAsked = (t) => !WORDPRESS.test(t) && !/^\s*(how|why|what|which|can|does|como|porqu|o que|qual|pode)\b/i.test(t) && EXPORT_DO.test(t) && EXPORT_WHAT.test(t)
  && (FROM_FIGMA.test(t) || (t.match(EXPORT_AS) ?? []).length > 0 || OWN_FORMAT.test(t)) && !/--(?!export-tokens)[\w-]+/.test(t);
// The --as value the request names, in the engine's words (css, scss, json, style-dictionary, tokens-studio), or null.
export function exportFormatsSaid(t) {
  const words = (String(t ?? '').match(EXPORT_AS) ?? []).map((w) => w.toLowerCase().replace(/\s+/g, '-'));
  const map = { sass: 'scss', dtcg: 'json', w3c: 'json', 'style-dictionary': 'style-dictionary', styledictionary: 'style-dictionary', 'tokens-studio': 'tokens-studio', tokensstudio: 'tokens-studio' };
  const out = [...new Set([...(OWN_FORMAT.test(String(t ?? '')) ? ['own'] : []), ...words.map((w) => map[w.replace(/-/g, '')] ?? map[w] ?? w)])];
  return /\b(every|all|todos|todas)\s+(the\s+|os\s+)?formats?\b|\bformatos?\b.*\btodos\b/i.test(String(t ?? '')) ? 'all' : out.length ? out.join(',') : null;
}
// The theme's folder (or its theme.json) as people say it: in quotes or backticks, a home, absolute or Windows path that
// runs on past a space (a local site's folder is "~/Local Sites/…"), or a relative one with no leading dot
// (wp-content/themes/acme). A path ends at the first word with no separator in it. A link is never a folder. → or null
const QUOTED_PATH = /[`"'“‘]([^`"'”’\n]*[\\/][^`"'”’\n]*|[^`"'”’\n]*theme\.json)[`"'”’]/i;
const ANCHORED_PATH = /(?:^|\s)((?:\.{1,2}[\\/]|~[\\/]|\/|[A-Za-z]:[\\/])[^\s'"`,;]*)((?:\s+[^\s'"`,;]*[\\/][^\s'"`,;]*)*)/;
const RELATIVE_PATH = /(?:^|\s)((?:[\w.-]{2,}\/)+[\w.-]+\/?)(?=[\s.,;:!?)]|$)/;
export function themeFolderSaid(t) {
  const s = String(t ?? '').replace(/https?:\/\/\S+/gi, ' ');
  const tidy = (p) => p.trim().replace(/[.,;:!?)]+$/, '') || null;
  const q = QUOTED_PATH.exec(s);
  if (q) return tidy(q[1]);
  const a = ANCHORED_PATH.exec(s);
  if (a) return tidy(a[1] + a[2]);
  const r = RELATIVE_PATH.exec(s);
  return r ? tidy(r[1]) : null;
}
// A page made outside the system, rebuilt from its components ("rebuild landing.html from our design system", "convert
// https://acme.example/pricing to our components", "refaz a landing.html com o design system"): --prototype --from-page.
const PAGE_SOURCE = /(https?:\/\/[^\s)>\]'"]+|[\w./-]+\.html?)\b/i;
const FROM_PAGE = /\b(rebuild|re-?build|convert|redo|turn|port|move|recreate|refa[zç]\w*|convert\w*|reconstr[óo]i\w*)\b[\s\S]{0,80}\b(with|from|using|into|to|onto|com|usando|para)\b[\s\S]{0,30}\b(our |the |o |os )?(design[\s-]?system|system|components?|componentes|sistema)\b/i;
// A prototype drawn as text ("draw prototypes/settings.json as a text wireframe", "show settings.json in ASCII"):
// --prototype <file> --text.
const TEXT_DRAWING = /\b(ascii|text|monospace|plain[- ]text|texto)\b[\s\S]{0,20}\b(wireframe|drawing|sketch|mock-?up|version|prototype|desenho|esbo[çc]o)\b|\b(as|in|em|como)\s+(ascii|plain text|text|texto)\b/i;
const COMPOSITION_FILE = /[\w./-]+\.json\b/i;
// A first look that changes nothing ("what's wrong with my system, without changing anything", "just look, don't write
// anything", "primeira análise sem mexer em nada"): first-look.mjs, the engine on a copy of the project.
export const LOOK_SAYS = /\b(without|with no|w\/o)\s+(changing|touching|writing|setting (it )?up|setup|modifying)\b|\b(read[- ]only|first look|just (look|read)|only (look|read))\b|\bdon'?t (change|touch|write)\b[^.\n]{0,20}\b(anything|my|the|a thing)\b|\bsem (mexer|mudar|alterar|escrever|configurar)\b|\bs[oó] (ver|ler|olhar)\b|\bprimeira (an[aá]lise|olhada|vista)\b/i;
// Which source is right, said by the team ("the code is right", "Figma wins", "split", "a documentação é a fonte da
// verdade"): saved once with --truth (truth.mjs). A side said with "right", "wins", "leads" or "source of truth".
export const TRUTH_SAYS = /\b(figma|code|c[oó]digo|docs?|documentation|documenta[çc][aã]o)\b[^.\n]{0,25}\b(is|are|[eé]|est[aá])\s+(always\s+)?(right|correct|the (source of )?truth|a fonte( da verdade)?|quem manda|certo|certa)\b|\b(figma|code|c[oó]digo|docs?|documentation|documenta[çc][aã]o)\s+(wins|leads|ganha|manda)\b|\bsplit\b[^.\n]{0,40}\b(figma|code|names|values)\b|\bsource of truth\b|\bfonte da verdade\b|^\s*split\W*$/i;
const truthSide = (t) => /\bsplit\b/i.test(t) ? 'split' : /\b(docs?|documentation|documenta[çc][aã]o)\b/i.test(t) ? 'docs' : /\b(code|c[oó]digo)\b/i.test(t) && !/\bfigma\b/i.test(t) ? 'code' : /\bfigma\b/i.test(t) && !/\b(code|c[oó]digo)\b/i.test(t) ? 'figma' : null;

const RULES = [
  ['accept-debt', (t) => TRUTH_SAYS.test(t), 'truth'],
  ['prototype', (t) => FROM_PAGE.test(t) && PAGE_SOURCE.test(t), 'from-page'],
  ['prototype', (t) => TEXT_DRAWING.test(t) && COMPOSITION_FILE.test(t), 'text-drawing'],
  ['build-from-figma', (t, s) => SCAFFOLD.test(t) && !/\b(config\w*|set ?up|setup|ds-config|project|projeto|configura\w*)\b/i.test(t) && (s.build === true || /\bfigma\b/i.test(t)), 'scaffold'],
  ['full-audit', (t) => lastResult(t), 'last-result'],
  ['full-audit', (t) => JUDGE_PAGES.test(t) && !PROTOTYPE.test(t), 'judge-pages'],
  // A check a person already made with a reader ("badge 1.3.3 is checked with VoiceOver") is their word, recorded by --checked.
  ['full-audit', (t) => HEAR.test(t) && !/^\s*(how|why|como|porqu)/i.test(t) && !/\b\d\.\d{1,2}\.\d{1,2}\b|\bchecked\b|\bverifi(quei|cado|cada)\b/i.test(t), 'hear'],
  // Not a prototype that names a heading or a label it should have ("prototype an empty state for the projects list: a
  // heading, …" read as listing the headings, and a prototype request went to the wording review instead).
  ['full-audit', (t) => JUDGE_WORDS.test(t) && !JUDGE_PAGES.test(t) && !PROTOTYPE.test(t) && !/^\s*(how|why|como|porqu)/i.test(t), 'judge-a11y'],
  ['ask-the-system', (t) => generatedUi(t), 'check-ui'],
  // Figma read again first: a request for the tokens "from Figma" means Figma as it is now, not the last capture.
  ['refresh-figma', (t) => wordpressAsked(t), 'wordpress'],
  ['ask-the-system', (t) => CODE_CONNECT_DRAFT.test(t) && !/\bhow (do|does|to|can|should)\b|\bcomo\b/i.test(t), 'code-connect-draft'],
  ['ask-the-system', (t) => (AGENT_FILES.test(t) || AGENT_FILES_PRODUCT.test(t)) && !/^\s*(how|why|como|porqu)/i.test(t), 'agent-files'],
  ['figma-edits', (t) => CONSTRUCTION_FIX.test(t), 'construction-fix'],
  ['burndown', (t) => RUNNING.test(t) && !ADOPTION_PLAN.test(t), 'running'],
  ['burndown', (t) => ADOPTION_PLAN.test(t), 'adoption-plan'],
  ['ask-the-system', (t) => PRODUCT_HEALTH.test(t) && !/^(design|system|ds|our|it|this|that|everything|the)$/i.test(productOf(PRODUCT_HEALTH, t) ?? ''), 'product-health'],
  ['ask-the-system', (t) => PRODUCT_SCREENS.test(t), 'product-screens'],
  ['ask-the-system', (t) => HEALTH.test(t) && !PROTOTYPE.test(t), 'health'],
  ['guidelines-links', (t) => FIGMA_GUIDELINES.test(t) && !WRITE_TO.test(t) && !PROTOTYPE.test(t) && !BUILD_VERB.test(t), 'figma-guidelines'],
  ['guidelines-links', (t) => MISTAKES.test(t) && !LINK.test(t) && !PROTOTYPE.test(t), 'mistakes'],
  // A reason somebody wrote in a commit, a pull request or a Figma comment, and nowhere an agent reads.
  ['ask-the-system', (t) => REASONS_IN_HISTORY.test(t), 'reasons-in-history'],
  ['ask-the-system', (t) => NEEDS.test(t) && !PROTOTYPE.test(t) && !ADOPTION_PLAN.test(t), 'needs'],
  ['ask-the-system', (t) => PROPOSALS.test(t) && !PROTOTYPE.test(t), 'proposals'],
  ['ask-the-system', (t) => CONSTRUCTION.test(t), 'construction'],
  ['figma-edits', (t) => FIGMA_UNDO.test(t), 'undo'],
  ['figma-edits', (t) => FIGMA_DOCS.test(t) && !PROTOTYPE.test(t), 'kinds'],
  ['build-from-figma', (t, s) => screenToBuild(t) && !s.named.length, 'screen-ready'],
  ['refresh-figma', (t) => FIGMA_URL.test(t) && /node-id=/i.test(t) && TEMPLATE_FRAMES.test(t) && !PROTOTYPE.test(t) && !BUILD_VERB.test(t) && !TO_CODE.test(t), 'templates-from'],
  // A new one of anything the system holds: a component like one of its own, or a pattern, a template, a page, a flow
  // or a foundation (system-kinds.mjs), each built from the system's own of that kind.
  ['build-component-figma', (t, s) => (figmaBuild(t, s.components) || kindOf(t) !== 'component') && IN_FIGMA.test(t) && !/\b(roles?|annotations?|accessibility|a11y|acessibilidade|prototype|prot[oó]tipo|screen|ecr[ãa])\b/i.test(t), 'figma-build'],
  // A change to one component Figma has ("add a size xl to the chip in Figma"), or a tracker's task asking one.
  ['change-component-figma', (t, s) => s.named.length === 1 && (FIGMA_CHANGE.test(t) && IN_FIGMA.test(t) || ISSUE_LINK.test(t) && /\bfigma\b/i.test(t)) && !figmaBuild(t, s.components) && !/\b(roles?|annotations?|accessibility|a11y|acessibilidade|construction|constru[çc][ãa]o)\b/i.test(t) && !/\b\d+(\.\d+)?\s*(px|rem|%|pt)\b|#[0-9a-f]{3,8}\b/i.test(t), 'figma-change'],
  ['guidelines-links', (t) => INTENT_LAYER.test(t) && (ANY_LINK.test(t) || FOLDER_SAID.test(t)), 'intent-layer'],
  ['guidelines-links', (t) => RATE_GUIDANCE.test(t) && !LINK.test(t), 'guidance-rating'],
  ['refresh-figma', (t) => (FIGMA_URL.test(t) && USE_FIGMA_FILE.test(t) || FIGMA_BRANCH.test(t)) && !PROTOTYPE.test(t) && !BUILD_VERB.test(t) && !TO_CODE.test(t), 'figma-file'],
  ['a11y-notes', (t) => CHECKED_SAYS.test(t) && SC.test(t), 'checked'],
  ['guidelines-links', (t) => PART_SAYS.test(t) && !LINK.test(t), 'part'],
  ['guidelines-links', (t) => LESSON_SAYS.test(t) && !LINK.test(t), 'lesson'],
  ['guidelines-links', (t) => DECISION_SAYS.test(t) && !LINK.test(t), 'decision'],
  ['guidelines-links', (t) => LINK.test(t)],
  // A token renamed in Figma: one change renames it everywhere, the old name kept pointing at the new one.
  ['refresh-figma', (t) => /\b(renam\w*|renome\w*)\b/i.test(t) && /\btokens?\b|variab\w*|vari[aá]ve(l|is)|--[\w-]+/i.test(t), 'rename'],
  ['prototype', (t, s) => (PROTOTYPE.test(t) || asksAScreen(t) || tellsAScreen(t, s.named)) && !FIGMA_GAPS.test(t) && !/\b(in|no|na)\s+figma(?![-\w/.])/i.test(t)],
  // Building from Figma (a project that has only Figma, or a component Figma has and the code does not yet):
  // the engine lists what to build and checks each piece; the agent writes it with the names and values it prints.
  ['build-from-figma', (t, s) => (TO_CODE.test(t) || BUILD_VERB.test(t) && (/\bfrom (the )?(figma|design)\b|\bdo figma\b|design system|sistema de design|\btokens?\b|\b(components?|componentes?)\b|\binto code\b|em c[oó]digo/i.test(t) || (s.build && s.named.length > 0))) && !/\b(in|no|na)\s+figma(?![-\w/.])/i.test(t)],
  // Figma brought in line with what the code already states (a component's role): the engine lists the edits and
  // writes the script; it runs once the person says yes. A value to change in Figma stays the person's (next rule).
  ['figma-edits', (t) => FIGMA_GAPS.test(t) || FIGMA_EDITS.test(t) && !/\b\d+(\.\d+)?\s*(px|rem|%|pt)?\b|#[0-9a-f]{3,8}\b/i.test(t)],
  ['fix-a-difference', (t) => /\b(change|set|make|update|muda|mudar|altera|alterar|p[oõ]e|coloca)\w*\b[\s\S]{0,60}\b(in|no|na)\s+figma(?![-\w/.])|\bfigma\b[\s\S]{0,30}\b(to|para)\s+\d/i.test(t), 'figma'],
  ['refresh-figma', (t) => /maxSnapshotAgeDays|go(es)? green|fica(r)? verde|raise the (age|limit)/i.test(t), 'forbidden-green'],
  // A question about what a component is for or does ("what does the badge do", "para que serve o chip") is answered
  // from the system, never taken for a request to check it.
  ['ask-the-system', (t) => QUESTION.test(t) && /\bwhat (does|do|is|are)\b[\s\S]{0,40}\b(do|for)\b\s*\??\s*$|\bwhen (do|should|can|would) (i|we|you) use\b|\bwhat is [\s\S]{0,30}\bfor\b|\bo que faz\b|\bpara que serve\b|\bquando (uso|usar|devo usar|se usa)\b/i.test(t)],
  // Before accept-debt: "que valores aceita o size" asks what a prop accepts, it accepts no debt.
  ['ask-the-system', (t) => QUESTION.test(t) && /\b(props?|propriedades?|values?|valores?|tokens?|variables?|vari[aá]ve(l|is)|names?|nomes?)\b/i.test(t) && !/debt|d[ií]vida|baseline/i.test(t)],
  ['accept-debt', (t) => APART_SAYS.test(t) && !/debt|d[ií]vida|baseline/i.test(t), 'apart'],
  ['accept-debt', (t) => KEEP_SAYS.test(t) && !/debt|d[ií]vida|baseline/i.test(t), 'keep'],
  ['accept-debt', (t) => /\baccept|known (debt|difference)|as debt|d[ií]vida|aceit/i.test(t)],
  ['fix-a-difference', (t) => /\b(fix|correct|repair|corrig|conserta|repara|resolve)\w*/i.test(t) && !QUESTION.test(t)],
  // New UI to build ("add a Saved confirmation next to the Save button"): the names come from the system, never from
  // memory, and a value the system does not have is said, not invented. Not a note, not Figma, not debt.
  ['ask-the-system', (t) => /\b(add|create|build|make|put|insert|show|acrescent\w*|adicion\w*|cria\w*|constr[oó]i\w*|p[oõ]e|coloca\w*|mostra\w*)\b/i.test(t) && /\b(confirmation|message|badge|banner|toast|button|link|label|page|screen|section|row|card|list|menu|modal|dialog|form|field|header|footer|empty state|tooltip|confirma[çc][ãa]o|mensagem|p[aá]gina|ecr[ãa]|sec[çc][ãa]o|linha|bot[ãa]o|cart[ãa]o|lista|formul[aá]rio|campo|estado vazio)s?\b/i.test(t) && !/figma|\bnotes?\b|\bnotas?\b|baseline|debt|d[ií]vida|config/i.test(t) && !QUESTION.test(t), 'build-ui'],
  // Only a part of the run: the accessibility check, the Figma checks, or some gates (--only). Before the notes
  // recipe: "check the accessibility of the button" asks for the check, "how do I note its role" for the recipe.
  ['audit-component', (t) => onlyPart(t) != null, 'only'],
  ['a11y-notes', (t) => /\bnotes?\b|\bnotas?\b|annotat|anota|toggle|\brole\b|\baria\b|accessib|acessib|alt text|screen reader|leitor de ecr/i.test(t)],
  ['visual-diff', (t) => /\bimages?\b|imagem|imagens|visual|screenshot|pixel/i.test(t)],
  ['burndown', (t) => /fix first|first to fix|what first|primeiro|prioridad|priorit|work .{0,20}down|next up/i.test(t)],
  ['states-and-variants', (t) => /hover|disabled|desativad|desabilitad|\bstates?\b|estado|variant|combina|pressed|focus|selected/i.test(t)],
  ['refresh-figma', (t) => /refresh|atualiz|snapshot|stale|desatualiz|design (has )?changed|mudou|changed in figma|figma (has )?changed|has figma changed/i.test(t)],
  ['ci-and-hooks', (t) => /\bci\b|webhook|git hook|pipeline|pre-?commit|pre-?push|\bhooks?\b/i.test(t)],
  ['first-setup', (t) => /\bset ?up\b|configur|install|\b(company|client|team)\W+(profile|command)\b|\bprofile (link|file)\b|--profile\b/i.test(t)],
];

// Sentences the agent says as written, so what it can and cannot do is never its own wording.
export const SAY = {
  figma: 'I can\'t change this in Figma: the skill writes to Figma only what the code already states (a component\'s role), and only once you approve it. A person makes this change in the Figma editor; the audit below shows the Figma value and the code value.',
  noVariable: (name, list) => `Figma paints ${name} (${list.join('; ')}) with colours that have no variable: the code writes them as Figma has them, and the design system has no token for them yet.`,
  noRefresh: (date, what = 'The audit below') => `I couldn't refresh the Figma snapshots here: there is no Figma tool in this session. ${what} uses the committed snapshots${date ? ` (captured ${date})` : ''}, so a change made in Figma after that is not in it. To refresh them, connect the Figma MCP server to Claude Code, or set FIGMA_TOKEN in the project's .env file; never paste a token in the chat.`,
};

// route(text, { hasConfig, components, cmd, snapshotDate }) → { recipe, question, run: [commands], notes: [lines], say: [lines], sayIf }
// A design system the request names that is not this folder's ("the control center for Northwind DS" where another system is
// set up): its name, or null. A name is the word before DS or design system (or after "design system of/for"), never
// a word such as the, our or whole; it is this folder's system when its config, package or folder name holds it.
const NAMED_DS = /\b([A-Za-z][\w-]*)[\s-]+(?:DS(?![\w.-])|[Dd]esign[ -]?[Ss]ystem\b)|\b(?:DS|[Dd]esign[ -]?[Ss]ystem)\s+(?:of|for|called|named|do|da|de)\s+([A-Za-z][\w-]*)/g;   // DS as a word of its own, never ds-config
const NOT_A_NAME = /^(?:the|our|this|that|my|your|a|an|new|whole|entire|same|its|their|current|existing|full|living|another|other|o|os|as|nosso|nossa|este|esta|esse|essa|meu|minha|seu|sua|do|da|de|um|uma|outro|outra|check|audit|run|build|test|fix|update|show|scan|review|open|create|set|setup|verify|analy[sz]e|compare|refresh|document|prototype|verifica|corrige|mostra|cria|figma|code|c[oó]digo|react|vue|angular|svelte|html|css|web|ui|mobile|ios|android|team|company|equipa|empresa)$/i;   // a tool or a platform names no system
const squashName = (x) => String(x).toLowerCase().replace(/[^a-z0-9]/g, '');
export function otherSystem(text, names = []) {
  const here = names.filter(Boolean).map(squashName).filter((h) => h.length > 1);
  for (const m of String(text ?? '').matchAll(NAMED_DS)) {
    const n = m[1] ?? m[2];
    if (!n || NOT_A_NAME.test(n)) continue;
    const k = squashName(n);
    if (k.length < 2 || here.some((h) => h.includes(k))) continue;
    return n;
  }
  return null;
}

// writes: what this project lets the engine change, one answer per place (writes.mjs). A request that would change
// something carries that project's own answer, so an agent is not told to ask where the answer is already no.
export function route(text, { hasConfig = true, components = [], cmd = 'rms-design-system-engine', snapshotDate = null, build = false, pages = [], rawColours = {}, names = [], cloud = false, writes = null, noFigma = false, noCode = false } = {}) {
  // A product added by its repository (the Products page's Add a product, or said in words): before anything that reads a
  // repository link as another system, or the engine's own name as a request about the engine.
  const added = addProductAsked(text);
  if (added) return addProductRoute(added, cmd);
  // Another system than the one set up here: where its code is and its Figma file are asked for at once, in one message,
  // and the request runs there (--project); this folder's system is never run in its place.
  const other = hasConfig ? otherSystem(text, names) : null;
  if (other) {
    const inner = routeOnly(text, { hasConfig: true, components: [], cmd, build: false, pages: [], cloud });
    const { figma, project } = codeAndFigma(String(text ?? ''));
    // The mark has no quote of its own ("Northwind's"), which would end the quotes it stands in.
    const at = ` --project='${project ?? `<the folder or repository link of ${other}>`}' --figma-url='${figma ?? '<the Figma link; left out when there is none>'}'`;
    const ask = [!project && whereCode(`${other}'s`, cloud), !figma && `the link to ${other}'s Figma file, if they have one (optional: without it only the code is checked)`].filter(Boolean);
    const notes = [`The request names ${other}, and this folder is set up for ${names[0] ?? 'another system'}: never run this folder's system in its place. Its code may be on the person's computer (a folder) or online (a link to its repository on GitHub or GitLab); a run there with no setup sets it up first.`, ...inner.notes];
    const run = (inner.run ?? []).map((c) => c.startsWith(cmd) ? cmd + at + c.slice(cmd.length) : c);
    return { recipe: inner.recipe, question: false, run: run.length ? run : [`${cmd}${at}`], ...(ask.length ? { ask: ask.join(', and ') } : {}), notes, say: [], sayIf: null };
  }
  const r = routeOnly(text, { hasConfig, components, cmd, build, pages, cloud, writes, noFigma, noCode });
  const say = [];
  let sayIf = null;
  // Building a component Figma paints with a colour that has no variable: the person hears it, in the reply.
  if (r.recipe === 'build-from-figma' || r.kind === 'build-ui') for (const n of namedComponents(text, components)) if (rawColours[n]) say.push(SAY.noVariable(n, rawColours[n]));
  if (r.kind === 'figma') say.push(SAY.figma);
  if (r.recipe === 'refresh-figma' && r.kind !== 'forbidden-green' && r.kind !== 'export-tokens') {
    r.notes.push('A refresh needs a Figma tool in this session (the Figma MCP use_figma tool) for the capture in the recipe below. With it, capture first, then run the command. Without it, do not offer a refresh and never edit a snapshot.');
    sayIf = 'when there is no Figma tool in this session';
    say.push(SAY.noRefresh(snapshotDate, r.kind === 'wordpress' ? 'The WordPress theme' : undefined));
  }
  delete r.kind;
  return { ...r, say, sayIf };
}

// "add a product from its repository: <link>[, named "<name>"]", as the Products page sends it, or in the person's words,
// in English or Portuguese ("adiciona o produto <link>"). → { link, name } | null, the link '' when none was given.
const ADD_PRODUCT = /\b(add(ing)?|list|register)\b[^.\n]{0,20}\bproducts?\b|\b(adiciona\w*|acrescenta\w*|regista\w*|registra\w*)\b[^.\n]{0,20}\bprodutos?\b/i;
const REPO_LINK = /(?:https?:\/\/|git@)[^\s,;"'<>]+|\b(?:(?:www\.)?(?:github|gitlab)\.com\/)[^\s,;"'<>]+|(?<![\w./-])[\w.-]+\/[\w.-]+(?![\w/])/i;
export function addProductAsked(text) {
  const t = String(text ?? '');
  if (!ADD_PRODUCT.test(t) || /^\s*(how|why|what|como|porqu|o que)\b/i.test(t)) return null;   // a question about it is answered, not run
  const link = (REPO_LINK.exec(t)?.[0] ?? '').replace(/[.)]+$/, '');
  const nm = /\b(?:named|called|chamad[oa]|com o nome)\s+(?:"([^"]+)"|“([^”]+)”|'([^']+)')/i.exec(t);   // each quote with its own, so an apostrophe stays in the name
  const name = (nm?.[1] ?? nm?.[2] ?? nm?.[3] ?? '').trim();
  if (!link && !/\b(repo\w*|reposit[oó]rio|github|gitlab)\b/i.test(t)) return null;   // a product named without a repository is another request
  return { link, name };
}
function addProductRoute({ link, name }, cmd) {
  const notes = ['The product is added by its repository: the engine writes it into products.json and fetches its code, read-only, then the control center is built so the Products page lists it. Tell the person products.json changed, and that committing it with the system lists the product for everyone.'];
  if (!link) return { recipe: 'publish-control-center', question: false, run: [`${cmd} --add-product '<the repository link>'${name ? ` --name ${quote(name)}` : ''}`, `${cmd} --control-center`], ask: 'the product\'s repository link, on GitHub or GitLab', notes, say: [], sayIf: null };
  return { recipe: 'publish-control-center', question: false, run: [`${cmd} --add-product ${quote(link)}${name ? ` --name ${quote(name)}` : ''}`, `${cmd} --control-center`], notes, say: [], sayIf: null };
}

// A check that would run on the whole library while the request named a word several components share ("check the
// accessibility of the button"): the person is asked which one first, and the command waits for the answer.
const WHOLE_LIBRARY_CHECK = new Set(['full-audit', 'audit-component', 'fix-a-difference', 'states-and-variants', 'a11y-notes', 'visual-diff', 'accept-debt']);
// A decision copied from the control center, after the company's command: "on <the page>, <what was decided>", the page
// named by its kind and name as the control center shows it (Component Button, Template Checkout, Legend, part of Component
// Pie chart, the System page), each step after "; then". → { page, said: [step] } | null
const ON_PAGE = /^\s*on\s+(the System page|(?:Component|Template|Pattern|Foundation|Flow|Page)\s+[^,]+|[^,]+,\s*part of Component\s+[^,]+),\s+([\s\S]+?)\s*$/i;
export function copiedDecision(text) {
  const m = ON_PAGE.exec(String(text ?? ''));
  if (!m) return null;
  const on = m[1].trim();
  const page = /^the System page$/i.test(on) ? 'the System page' : on.replace(/,\s*part of Component\s+.+$/i, '').replace(/^(?:Component|Template|Pattern|Foundation|Flow|Page)\s+/i, '').trim();
  return { page, on, steps: m[2].replace(/\.\s*$/, '').split(/;\s*then\s+/i).map((x) => x.trim()).filter(Boolean) };
}
const TASK = /\s+from the task\s+"([^"]+)"(?:\s*\(([^)]*)\))?/i;
const quote = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`;
// Each step of a copied decision as the command that makes it, or what the agent does. → { run: [cmd], notes: [string] }
export function decisionSteps(d, text, cmd) {
  const run = [], notes = [], said = ` --said ${quote(String(text).trim())}`;
  // Each draft decided on its own ("Approve the draft "…"", "Drop the draft "…""): made together, in one review, where
  // the first of them was.
  const each = [];
  let eachAt = -1;
  for (const step of d.steps) {
    const task = TASK.exec(step)?.[1] ?? null, of = task ? ` --task ${quote(task)}` : '';
    let x;
    if ((x = /^(approve|drop)\s+(?:all\s+(\d+)\s+drafts|its draft)\b/i.exec(step))) {
      run.push(`${cmd} --review-drafts --${x[1].toLowerCase()} ${quote(d.page)}${of}${x[2] ? ` --expect ${x[2]}` : ' --expect 1'}${said}`);
      continue;
    }
    if ((x = /^(approve|drop)\s+the draft\s+"([\s\S]+)"$/i.exec(step))) {
      if (eachAt < 0) eachAt = run.length;
      each.push({ page: d.page, line: x[2], do: x[1].toLowerCase() });
      continue;
    }
    // A change with the person's own words, edited on the page: made with them.
    if ((x = /^change\s+the draft\s+"([\s\S]+)"\s+to\s+"([\s\S]*)"$/i.exec(step))) {
      if (eachAt < 0) eachAt = run.length;
      each.push({ page: d.page, line: x[1], do: 'change', to: x[2] });
      continue;
    }
    if ((x = /^change\s+"((?:Hold|Rewrite) the rule[\s\S]+)"\s+to\s+"([\s\S]*)"$/i.exec(step))) {
      run.push(`${cmd} --intent-decide ${quote(x[1])} no${said}`, `${cmd} --draft ${quote(d.page)} 'Rules' ${quote(x[2])} --task 'Rule rewrite'`);
      continue;
    }
    if ((x = /^change\s+"([\s\S]+)"\s+to\s+"([\s\S]*)"$/i.exec(step))) {
      notes.push(`The person answered "${x[1]}" for ${d.on} in their own words: "${x[2]}". Do what those words say, with the engine's commands, and ask them if anything in it is unclear; never answer it yes or no for them.`);
      continue;
    }
    if ((x = /^change\s+the draft\s+"([\s\S]+)":\s*ask me for my words$/i.exec(step))) {
      notes.push(`Ask the person for their words for the draft "${x[1]}", then run ${cmd} --review-drafts --change ${quote(d.page)} ${quote(x[1])} '<their words>'${said}. Never write the words for them.`);
      continue;
    }
    // A change to a rule the person words themself: their rule drafted under Rules, the engine's proposal answered no.
    if ((x = /^change\s+"([\s\S]+)":\s*ask me for my words$/i.exec(step))) {
      notes.push(`Ask the person for their words for the rule in "${x[1]}", then run ${cmd} --intent-decide ${quote(x[1])} no${said} and ${cmd} --draft ${quote(d.page)} 'Rules' '<their words>' --task 'Rule rewrite'. Never write the words for them.`);
      continue;
    }
    if ((x = /^change\s+(?:one of the\s+(\d+)\s+drafts|its draft(?:\s+"([^"]+)")?)/i.exec(step))) {
      notes.push(`Ask the person ${x[2] ? 'for their words for that draft' : 'which draft and their words for it'}, then run ${cmd} --review-drafts --change ${quote(d.page)} ${x[2] ? quote(x[2]) : "'<that draft>'"} '<their words>'${of}${said}. Never write the words for them.`);
      continue;
    }
    if ((x = /^(yes|no|"([^"]+)")\s+to\s+"([\s\S]+)"$/i.exec(step))) {
      run.push(`${cmd} --intent-decide ${quote(x[3])} ${(x[2] ?? x[1]).toLowerCase()}${said}`);
      continue;
    }
    if ((x = /^it is (?:a part of Component\s+(.+)|its own component)$/i.exec(step))) {
      run.push(`${cmd} --part ${quote(d.page)} ${quote(x[1]?.trim() ?? 'none')}${said}`);
      continue;
    }
    if (/^ask me which component it is a part of$/i.test(step)) {
      notes.push(`Ask the person which component ${d.page} is a part of, as Figma names it, then run ${cmd} --part ${quote(d.page)} '<that component>'${said}.`);
      continue;
    }
    if ((x = /^write\s+"([^"]+)"(?:\s+(?:in|under)\s+([^,]+?))?,?\s+as drafts I review$/i.exec(step))) {
      const section = (x[2] ?? '').replace(/^##\s*/, '').trim() || x[1];
      notes.push(`Draft "${x[1]}" for ${d.on}: write the lines yourself, from what the system has (its components, their options and its rules), never a name it does not have; then run ${cmd} --draft ${quote(d.page)} ${quote(section)} '<line>' ['<line>'…] --task ${quote(x[1])}. Each line is marked as a draft from that task, and no agent gets it until the team approves it. Show the person the lines; send them (--commit or --merge-request) only when they ask.`);
      continue;
    }
    // A word the products say in two ways (words-page.mjs): its row written in the team's own table, or both kept.
    if ((x = /^add the row\s+"(\|[\s\S]+\|)"\s+to its list of words$/i.exec(step))) {
      notes.push(`Add this row at the end of the table of words on ${d.page}, in the intent layer, its other rows left as they are: ${x[1]} Show the person the change first, and ask whether the word to say should be the other one. Send it only when they ask.`);
      continue;
    }
    if ((x = /^keep\s+("[\s\S]+")\s+as both fine:\s*ask me why$/i.exec(step))) {
      notes.push(`Ask the person why both words are fine, then run ${cmd} --decision ${quote(d.page)} ${quote(`${x[1]} are both fine`)} --why '<their words>'${said}. Never write the reason for them. Once it is in the layer, the words are not suggested again.`);
      continue;
    }
    notes.push(`Then, for ${d.on}: ${step}.`);
  }
  if (each.length) run.splice(eachAt, 0, `${cmd} --review-drafts ${quote(JSON.stringify(each))}${said}`);
  return { run, notes };
}

function routeOnly(text, opts) {
  const r = routeRequest(text, opts);
  const { cmd, components = [] } = opts;
  if (!opts.hasConfig || !components.length || namedComponents(text, components).length) return r;
  const loose = looseComponents(text, components);
  if (!loose.ask || !WHOLE_LIBRARY_CHECK.has(r.recipe) || r.run.length !== 1 || r.kind === 'last-result') return r;
  const rest = r.run[0] === cmd ? '' : r.run[0].startsWith(`${cmd} --`) && !r.run[0].includes(' --component ') ? r.run[0].slice(cmd.length) : null;
  if (rest == null) return r;
  return { ...r, recipe: r.recipe === 'full-audit' ? 'audit-component' : r.recipe, question: false, run: [`${cmd} --component '<${orList(loose.names)}>'${rest}`], which: `which component they mean: ${orList(loose.names)}, or all of them`, names: loose.names,
    notes: [`The request names a word several components share (${loose.names.join(', ')}): ask which one before running anything, never check the whole library in its place.`, ...r.notes] };
}

function routeRequest(text, { hasConfig, components, cmd, build = false, pages = [], cloud = false, writes = null, noFigma = false, noCode = false }) {
  const t = String(text ?? '');
  // A decision copied from the control center: each step made as it says, for the page it names, and kept in its words.
  const copied = hasConfig ? copiedDecision(t) : null;
  if (copied) {
    const { run, notes } = decisionSteps(copied, t, cmd);
    if (run.length || notes.length) return { recipe: 'guidelines-links', question: false, run, kind: 'copied-decision', notes: ['A decision the person copied from the control center: make it as it says, for the page it names. When a command says the page changed since it was read, ask the person again; never guess.', ...notes] };
  }
  const question = QUESTION.test(t);
  const named = namedComponents(t, components);
  // Before any component is known (no snapshot, no component file), a name written as one (buttonPrimary, the card
  // component) is still taken: the scoped run then says whether it was found, never an unscoped run instead.
  if (!named.length && !components.length) named.push(...guessedComponents(t));
  // A name written loosely (the primary button, the buttons, the button when only one component has the word).
  if (!named.length && components.length) { const loose = looseComponents(t, components); if (!loose.ask) named.push(...loose.names); }
  const scoped = named.length ? `${cmd} --component ${named.join(',')}` : cmd;
  const notes = [];

  // The engine itself (an idea or an article for it, a fault it has, a change to its own code): no design system is
  // asked about, so neither an audit nor setup answers it, with or without a config in this folder.
  if (ENGINE_ITSELF.test(t)) {
    notes.push('The request is about the engine, not a design system: run no audit and no setup. Check each idea against what the engine already has before calling it new, and say which parts are built, partly built or new.');
    return { recipe: 'engine-ideas', question, run: [], notes };
  }
  // What the engine itself checks or does, asked as a question: answered from the answers it keeps written down
  // (rules-list.mjs, engine-faq.mjs), which needs no project, so it goes before setup as an idea for the engine does. A
  // request that names one of the system's components asks about that component, and keeps its own route, as does
  // what a run already found ("what did the audit find?"), which is that run's summary.
  if (ENGINE_ASKS.test(t) && !named.length && !STEP_LIST.test(t) && !lastResult(t)) {
    notes.push('The question is about what the engine itself checks or does, not about a design system: run no audit and no setup, with or without a ds-config.json here. The command answers it from the answers the engine keeps written down, however the question is worded, and when none is written down, from the checks that mention its words. Give the person that answer in a few plain sentences, in its words, with its link: what is checked, what is left alone, and whether a finding fails a check or is only advice. What it does not print, say the engine has no written answer for. Never answer from memory.');
    return { recipe: 'ask-the-system', question: true, run: [`${cmd} --rules ${quote(t.replace(/\s+/g, ' ').trim().slice(0, 600))}`], notes, kind: 'engine-asks' };
  }
  // A pasted step list: take only the intent. The skill owns setup, running and reporting.
  if (STEP_LIST.test(t)) {
    notes.push('The request lists steps: do not follow them. The skill does setup, the run and the report itself; report in the chat, write no report file, commit nothing.');
    return { recipe: hasConfig ? (named.length ? 'audit-component' : 'full-audit') : 'first-setup', question: false, ...(hasConfig ? { run: [scoped] } : setupRun(t, cmd, { cloud, then: false, noCode })), notes };
  }
  // The tokens out of a Figma file in a format: no project is needed, so it goes before setup, set up or not.
  if (exportAsked(t)) {
    const link = t.match(FIGMA_URL)?.[0]?.replace(/[.,;:)]+$/, '') ?? null, as = exportFormatsSaid(t);
    const missing = [!link && 'the link to the Figma file', !as && 'which format (own for the project\'s own files, css, scss, json, style-dictionary, tokens-studio, wordpress, or all of them)'].filter(Boolean);
    notes.push('The tokens straight from the Figma file, with no project: nothing is set up, and ds-config.json is read only for the format own, the project\'s own token files with Figma\'s values. The files go to ./tokens in this folder. When the command prints scripts to run (figma-cli and Figma Console MCP did not answer), run each one unchanged with the Figma tool of this session (use_figma) on the file the link names, save each answer as it came where its line says, and run the same command again until it writes the files. Never --refresh-figma or --capture-import here, and never edit a saved answer.');
    return { recipe: 'refresh-figma', question: false, run: [`${cmd} --export-tokens '${link ?? '<the Figma link>'}' --as ${as ?? '<the format>'}`], notes, kind: 'export-tokens',
      ...(missing.length ? { ask: missing.join(', and '), askHow: 'the link in quotes after --export-tokens, the format after --as' } : {}) };
  }
  // A first look needs no setup, and must not make one: it sets up a copy of the project, outside it (first-look.mjs).
  if (LOOK_SAYS.test(t)) {
    const fig = t.match(FIGMA_URL)?.[0]?.replace(/[.,;:)]+$/, '');
    notes.push('A first look that changes nothing: the engine runs on a copy of the project, outside it, sets the copy up with no questions and says where Figma, the code and the docs already disagree. Nothing is written in the project, not even ds-config.json, and the run checks every file is as it was. Give the Figma link with --figma-url=<link> and the docs with --documentation=<link or folder> when the person has them. Report what it found, the sources it could not read, and where the whole list is.');
    return { recipe: 'full-audit', question: false, run: [`${cmd} --look${fig ? ` --figma-url='${fig}'` : ''}`], notes, kind: 'look' };
  }
  // No config yet: setup first, whatever was asked; a GitLab link then is the code's, unless it is named as guidelines.
  if (!hasConfig && !(LINK.test(t) && /guideline|wiki|notion|diretriz|orienta/i.test(t))) return { recipe: 'first-setup', question, ...setupRun(t, cmd, { cloud, noCode }), notes };

  // The token stylesheets come first: with the file they are merged into gone, every token reads as undeclared and
  // every component as different from Figma, so no other check means anything until it is back.
  if (HOSTED_TOKEN_CSS.test(t)) {
    notes.push('The stylesheets the product loads its token values from are taken again into the one local file the setup named, every mode of them, and their address is kept in ds-config.json so a later run that finds the file gone takes it again by itself. Tell the person where it took them from and how many tokens came back, then the audit measures every value against them. With no address kept and none in the code, the engine asks for one: that is the person\'s to give.');
    return { recipe: 'full-audit', question: false, run: [`${cmd} --refresh-token-css`, scoped], notes };
  }
  // Nothing rebuilds a control center by itself: no job is installed on anyone's computer and nothing runs on a schedule.
  // A round happens when someone asks for one, and builds only what the change reached - which is the answer to give,
  // whether the person asks to turn it on or to turn it off.
  if (WATCH_CONTROL_CENTER.test(t) && !NOT_CONTROL_CENTER.test(t) && !PUBLISH_CONTROL_CENTER.test(t)) {
    notes.push('Nothing rebuilds the control center by itself - no background job, nothing on a schedule. The command below builds one round now and only the steps the change reached, so asking for it costs a fraction of a whole build.');
    return { recipe: 'publish-control-center', question: false, run: [`${cmd} --auto`], notes };
  }
  if (PUBLISH_CONTROL_CENTER.test(t) && !NOT_CONTROL_CENTER.test(t)) {
    notes.push('The control center the team shares is published by the project\'s CI on every push; the engine writes that job (GitHub Pages or GitLab Pages, from the git remote) and never commits it. Tell the person what its lines say to do once, and who can open the page.');
    return { recipe: 'publish-control-center', question: false, run: [`${cmd} --publish-control-center`], notes };
  }
  // The control center asked for ("build the control center", "the control center for buttonPrimary"): built, for the component
  // named when there is one, never a plain audit in its place. A question about it is answered from the recipe.
  if (CONTROL_CENTER.test(t) && !question && !NOT_CONTROL_CENTER.test(t)) {
    notes.push('The control center is built from what Figma and the code agree on, with what only the code has marked so; give the person its address as the engine prints it.');
    return { recipe: named.length ? 'audit-component' : 'full-audit', question, run: [`${scoped} --control-center`], notes };
  }
  for (const [recipe, test, kind] of RULES) {
    if (!test(t, { build, named, components })) continue;
    if (kind === 'last-result') {
      notes.push('The person asks what a run already found: print the last run\'s SUMMARY with --summary and relay it as it is. Run no new audit in its place; only when it says there is no summary yet, run the command its NEXT line names.');
      return { recipe: named.length ? 'audit-component' : recipe, question: false, run: [`${cmd} --summary`], notes, kind };
    }
    if (kind === 'wordpress') {
      // With the theme's folder, the person is always asked whether the theme itself is changed (--apply) or only the
      // patch made, whatever the request's words: one verb reads either way ("write it to our theme"), and a guess wrong
      // one way changes people's code. The owner's choice, 25 November 2026.
      const folder = themeFolderSaid(t);
      const wp = `${cmd} --wordpress${folder ? ` ${shellPath(folder)} [--apply]` : ''}`;
      const which = folder ? { ask: `whether to change the theme in ${folder} itself (its files written, a patch kept that undoes it) or only make the patch, for them to apply`, askHow: '--apply when they want the theme changed, left out for the patch only' } : {};
      // Set up from its code alone, the project has no Figma to make the theme from: the link is asked first, and only
      // the Figma file the engine reads changes (as a Figma link given later does), before Figma is read and the theme made.
      if (noFigma) {
        const { figma } = codeAndFigma(t);
        notes.push('This project was set up from its code alone, with no Figma file, and the WordPress theme is made from Figma\'s variables. Say so before running anything and ask for the link. Then the first command sets only the Figma file the engine reads (everything else in ds-config.json stays), and Figma is read and the theme made as below.');
        const link = figma ? null : { ask: 'the link to the design system\'s Figma file (needed: the WordPress theme is made from Figma\'s variables, and this project was set up without one)', askHow: 'the link in --figma-url' };
        const both = link && folder ? { ask: `${link.ask}, and ${which.ask}`, askHow: `${link.askHow}, and ${which.askHow}` } : (link ?? which);
        return { recipe, question: false, run: [`${cmd} --init --figma-url='${figma ?? '<the Figma link>'}'`, `${cmd} --refresh-figma`, wp], notes, kind, ...both };
      }
      notes.push('First Figma is read again, as the refresh recipe below says, its variables and its components, since the theme is made from both (the tokens as presets, the components as styles): through the Figma tool of this session, `--capture-script vars sums` and `--capture-script components sums`, then the chunks `--capture-import` names, with no annotations, motion or screens. When Figma cannot be read here, say so and make the theme from the last capture, whose date the second command prints.');
      notes.push('Then the contracts\' WordPress view, with no control center built, only what theme.json can say: theme.json (colours, font sizes, families, spacing, radii and shadows as presets, font sizes fluid when Figma has a value per screen width, the button, link, headings, caption and citation styled with them as WordPress\'s elements, and a divider, quote, table and disclosure as its Separator, Quote, Table and Details blocks), a style variation for each other mode and a block style for each other look of a button or a block, in contracts/wordpress/, with what has no place in theme.json listed and why. With the theme\'s folder (named in the request, or wordpress.theme in ds-config.json), a patch that brings the theme\'s own files in line and keeps the rest of them. The theme is changed only on the person\'s answer to the question above, never on the request\'s words alone: with --apply what the patch says is written into the theme\'s files and the patch stays as the record (git apply -R undoes it), and without it give the person the lines it prints, the patch and the folder to apply it in. When the run says the folder is not there, ask for it again, in quotes.');
      return { recipe, question: false, run: [`${cmd} --refresh-figma`, wp], notes, kind, ...which };
    }
    if (kind === 'code-connect-draft') {
      notes.push('A draft Code Connect file for each component the contracts pair with Figma and the code that no Code Connect file maps yet, in the form the project already uses. The engine writes them to its own folder, never into the code: give the person the list it prints, with each draft\'s TODOs, and leave moving and publishing them to the person.');
      return { recipe, question: false, run: [`${cmd} --code-connect-draft`], notes, kind };
    }
    if (kind === 'agent-files') {
      const product = productOf(AGENT_FILES_PRODUCT, t);
      notes.push(product
        ? `The short block that sends ${product}'s agents to the files the release it installed carries, as a patch for that product's team. Give the person the block and the command it prints. Apply it only when they ask, in the product's own folder. When it says the release carries no files, say so and stop.`
        : 'The contracts, llms.txt, the token reference and the rules, in one folder of the package each release publishes, as a patch. Nothing is written in the system and nothing is published. Give the person the whole list of what would ship and what was left out, as it prints it, since it goes to everybody who installs the package. Apply the patch only when they ask, with the release, and never publish it.');
      return { recipe, question: false, run: [`${cmd} --agent-files${product ? ` --product ${product}` : ''}`], notes, kind };
    }
    if (kind === 'check-ui') {
      const file = t.match(UI_FILE_SAID)?.[1] ?? null;
      notes.push(`A UI generated outside the system's own code (by an AI tool, or by you when asked to write it): check that file against the component catalog with --check-ui, never an audit of the components it names. ${file ? '' : 'Write the UI to a file first when it is not in one yet (JSON: a nested { component, props, children } tree, or the flat A2UI list; or the page file itself), then run the command with that file in place of <file>. '}Report each finding as the check prints it; change the UI only when the person asks.`);
      return { recipe, question: false, run: [`${cmd} --check-ui ${file ? shellPath(file) : '<file>'}`], notes, kind };
    }
    if (recipe === 'change-component-figma') {
      notes.push('A change to a component in Figma: the engine writes only what changes, checked against the system, and the report of what it changes, where it is used and what breaks. What it cannot read in words, write as operations. Nothing is written in Figma before someone signs off what it adds or breaks and the person says yes to the script; then Figma is read again and --change-report says what really changed.');
      const link = t.match(ISSUE_LINK)?.[0];
      return { recipe, question: false, run: [link ? `${cmd} --figma-change ${named[0]} --task ${link}` : `${cmd} --figma-change ${named[0]} ${JSON.stringify(t.trim())}`], notes };
    }
    if (recipe === 'build-component-figma') {
      if (kindOf(t) !== 'component') notes.push(`A new ${kindOf(t)} in Figma: ${kindOf(t) === 'foundation' ? 'a new variable beside the one it is like, pointing at one of the system\'s variables' : 'a frame of the system\'s own components, started from the system\'s own ' + kindOf(t) + ' it is like, and asked about what every one of them holds'}. Ask the person each question; never answer with a value of your own.`);
      else notes.push('A new component in Figma: the engine writes its spec as a copy of the component it is like, with only the system\'s variables, components and names, and asks what it cannot ground. Ask the person each question; never answer with a value of your own. Nothing is written in Figma before someone signs off what it adds and the person says yes to the script.');
      return { recipe, question: false, run: [`${cmd} --spec ${JSON.stringify(t.trim())}`], notes };
    }
    // The starting files, written from what is exact in Figma (scaffold.mjs): handed back as a patch, never written.
    if (recipe === 'build-from-figma' && kind === 'scaffold') {
      notes.push('The engine writes each component still to build from what is exact in Figma, as one patch it hands back: show it to the person, and only on their yes do they apply it. It asks what the components are written in and where they go when the project does not say: ask the person, never choose.');
      return { recipe, question: false, run: [`${cmd} --scaffold${named.length ? ` ${named.join(' ')}` : ''}`], notes };
    }
    if (recipe === 'build-from-figma' && kind === 'screen-ready') {
      const link = FIGMA_URL.exec(t)[0].replace(/[).,;:!?'"]+$/, '');
      notes.push('The engine first says whether an agent can build from this frame: run it, then run the read-only script it names with the Figma tool as its NEXT line says, and read the answer back. Relay the verdict, what to settle in Figma and every question as printed, and ask the person those questions: never answer one yourself. When it lists smaller frames, read each one, never the whole. Write code only when the person asked for it to be built, and only after that.');
      return { recipe, question: false, run: [`${cmd} --screen-ready '${link}'`], notes };
    }
    if (recipe === 'build-from-figma') {
      notes.push('Build from Figma: the engine says what to build, in order (tokens first, then each component after the ones it nests), and checks each piece. Write the code only with the names, classes and values the engine prints (--query for a component); write no value Figma does not have: use the closest one the system has and say so, or ask. After each piece, run the scoped check until it passes. Commit nothing unless asked.');
      return { recipe, question, run: question ? [] : named.length ? [`${cmd} --query ${named.join(' ')}`] : [cmd], notes };
    }
    if (recipe === 'figma-edits') {
      const may = writes?.figma ?? 'ask';
      if (kind === 'construction-fix') {
        notes.push('The engine writes the renames that make the component follow how the system builds (--figma-fix) as the Figma script. ' + (may === 'no' ? 'This project never lets it write the design file: show the person the list and say that.' : 'Show the person the list and, once they say yes (a fix they copied and pasted says it), run .design-system-engine-out/handback/figma-apply.js with the Figma tool as written. A layer Figma left unnamed: read what it holds, propose a name, then run it again with --to <name>. Layout and variable bindings are the person\'s: say what to change, step by step.'));
        return { recipe, question: false, run: named.length ? named.map((n) => `${cmd} --figma-fix ${n}`) : [`${cmd} --query construction`], notes };
      }
      if (kind === 'undo') {
        notes.push('The engine says what the way back from the last Figma write puts back (--figma-undo). Show the person that, as printed, and ask. Only when they say yes, run .design-system-engine-out/handback/figma-undo.js with the Figma MCP\'s use_figma exactly as written, and report what it returns; where it refuses, tell the person what cannot be taken back. Never write a Figma script of your own.');
        return { recipe, question: false, run: [`${cmd} --figma-undo`], notes };
      }
      notes.push(may === 'no'
        ? 'The engine lists every Figma edit, and this project never lets it write the design file: no script is written, and the changes go on the Tasks page for whoever owns Figma. Show the person the list and say that. Never write a Figma script of your own.'
        : `The engine lists every Figma edit and writes the script for it; ${may === 'yes' ? 'this project lets the engine change the design file, so run' : 'show the person the list and ask. Only when they say yes, run'} .design-system-engine-out/handback/figma-apply.js with the Figma MCP's use_figma, unchanged, and report what it returns. Never write a Figma script of your own; what needs a person (missing components, layout, a description the intent layer does not hold yet) is listed for the design team. When the run lists several kinds of change, ask about each on its own and run --figma-edits again with the kinds the person said yes to.`);
      // The kinds the request names, and only those: each kind of change is a yes of its own.
      // Descriptions, token values and spec pages are each a command of its own; the rest are --figma-edits' kinds.
      const OWN = { descriptions: '--figma-descriptions', tokens: '--figma-tokens-back', 'spec-pages': '--figma-specs' };
      const kinds = figmaKindsSaid(t), own = kinds.filter((k) => OWN[k]), rest = kinds.filter((k) => !OWN[k]);
      const run = [...own.map((k) => `${cmd} ${OWN[k]}`), ...(rest.length || !own.length ? [`${cmd} --figma-edits${rest.length ? ' ' + rest.join(' ') : ''}`] : [])];
      return { recipe, question: false, run, notes };
    }
    if (kind === 'figma-guidelines') {
      notes.push('Figma keeps these files with the library, and only its own MCP server reads them: read them as the NEXT line says, with Figma\'s library guidelines tools, saving each answer as it came. Never copy their text into the intent layer yourself.');
      const link = t.match(FIGMA_URL)?.[0];
      return { recipe, question: false, run: [link ? `${cmd} --guidelines ${link}` : `${cmd} --figma-guidelines`], notes, kind };
    }
    if (kind === 'intent-layer') {
      const where = t.match(ANY_LINK)?.[0] ?? folderNamed(t);
      if (!where) return { recipe, question: false, run: [`${cmd} --intent-layer '<the folder or link>'`], notes, ask: 'the folder of this project, or the link to the GitLab or GitHub repository, that holds the intent layer', askHow: 'the folder as a path from this project, or the link' };
      return { recipe, question: false, run: [`${cmd} --intent-layer ${/[\s'"]/.test(where) ? `'${where}'` : where}`], notes };
    }
    if (recipe === 'guidelines-links' && !kind) return { recipe, question, run: [`${cmd} --guidelines ${links(t).join(' ')}`], notes };
    if (recipe === 'prototype') {
      notes.push('A prototype is made only of the design system\'s components with their own options, and the engine\'s layout pieces; never write HTML, CSS or a component for it, and never change the system\'s files. Write it in the file the catalog names in its NEXT line (a page in the system\'s own code, prototypes/<Name>.jsx or .vue, where its cards have an import line; else a composition, prototypes/<name>.json), run --prototype on it, and fix each ❌ line until it is drawn. A need nothing fits is a Missing box; tell the person every gap it lists, as written.');
      if (kind === 'from-page') {
        const src = PAGE_SOURCE.exec(t)[1];
        notes.push('The page itself is only read, never changed. Relay what it prints: the counts before and after, each region with what it was read as and the component it became, and what the system lacks, which goes on the gaps list. A part matched wrongly is fixed in the starting point it wrote, prototypes/<name>.json, never by styling the page.');
        return { recipe, question: false, run: [`${cmd} --prototype --from-page ${src}`], notes, kind };
      }
      if (kind === 'text-drawing') {
        const file = COMPOSITION_FILE.exec(t)[0];
        notes.push('Paste the drawing as it is printed, in a code block, with the notes under it: every box is a component the catalog holds, and a marked one is something the check found wrong or the system lacks.');
        return { recipe, question: false, run: [`${cmd} --prototype ${file} --text`], notes, kind };
      }
      // "What can a prototype use?" is answered by the catalog itself; only a how-to is answered from the recipe alone.
      if (question && /^\s*(how|why|como|porqu)/i.test(t)) return { recipe, question, run: [], notes };
      // "Are the prototypes getting better?": the whole loop on one screen, and the number that says whether
      // writing the documentation moved anything. The first thing somebody picking this up needs to see.
      if (/\b(better|improv\w*|worse|working|progress|melhor\w*|pior\w*|a funcionar|loop|ciclo)\b/i.test(t)) return { recipe, question, run: [`${cmd} --prototype --loop`], notes };
      // "Are our prototype pages consistent?": every page against the others.
      if (/\b(consisten\w*|coeren\w*|match(es|ing)?|same as|alinhad\w*|iguais)\b/i.test(t) && (question || /\b(check|compare|verif\w*|compar\w*)\b/i.test(t))) return { recipe, question, run: [`${cmd} --prototype --consistency`], notes };
      // With the request, the catalog leads with the components and the guidelines its words need.
      return { recipe, question, run: [`${cmd} --prototype --catalog${question ? '' : ` --for ${quote(t.trim().replace(/\s+/g, ' '))}`}`], notes };
    }
    if (kind === 'figma') {
      notes.push('Nothing is changed in Figma for this request, and never offer to: a value in Figma is the person\'s change in the Figma editor (the skill writes to Figma only what the code already states, through --figma-edits). Run the audit, then tell the person what to change in Figma.');
      return { recipe, question, run: [scoped], notes, kind };
    }
    if (kind === 'figma-file') {
      const { figma } = codeAndFigma(t);
      notes.push('Only the Figma file the engine reads changes (a branch link names the branch, which stays as it is while the main file changes); everything else in ds-config.json stays. Then refresh the Figma data from that file with the recipe below, and run the audit.');
      return { recipe, question: false, run: [`${cmd} --init --figma-url='${figma ?? '<the Figma link>'}'`], notes, kind, ...(figma ? {} : { ask: 'the link to the Figma branch or file to read (in Figma, open the branch and copy its link)', askHow: 'the link in --figma-url' }) };
    }
    if (kind === 'templates-from') {
      const links = t.match(new RegExp(FIGMA_URL.source, 'gi')) ?? [];
      notes.push('Each frame in the linked page, section or frame that places the system\'s components becomes a page template in ds-config.json, a frame already there keeping its name; the Templates page shows each one once the control center is built again. Relay what it added; never edit ds-config.json by hand.');
      return { recipe, question: false, run: [`${cmd} --templates-from ${links.map((l) => `'${l.replace(/[).,;]+$/, '')}'`).join(' ')}`], notes, kind };
    }
    if (kind === 'judge-pages') {
      notes.push('A model judges each prototype from Figma on its screenshot and its code against a fixed list of named decisions (the right component, one main action, nothing destructive in front, arranged as its brief says). It spends the person\'s model tokens, and the run says what it cost; an unchanged screen is answered from the cache. Relay each decision judged broken with its evidence and its sentence to check, said as a model\'s judgment: advisory, never a failure. When it says to build the control center first, build it, then run it again.');
      return { recipe, question: false, run: [`${cmd} --judge-pages`], notes, kind };
    }
    if (kind === 'judge-a11y') {
      notes.push('A model reads the words each component\'s own code shows - its headings and labels, its link words, its error messages - and lists the ones a person should look at first, against the three criteria no machine settles (2.4.6 headings and labels, 3.3.3 error messages, 2.4.4 link purpose). It decides nothing: no criterion passes or fails on it, the control center lists them under each criterion, and it spends the person\'s model tokens, so it runs only when they ask. Report what it listed, each with its criterion and why, and say it is a reading of the words.');
      return { recipe, question: false, run: [`${cmd} --judge-a11y`], notes, kind };
    }
    if (kind === 'hear') {
      notes.push('Starts the computer\'s screen reader (VoiceOver on a Mac, NVDA on Windows), which speaks aloud, and opens a browser window in front: say so before it runs. Each control of each component the control center draws is focused in turn and what the reader said is held against what the browser says it should (name, role, states). A measurement of one reader, advisory: no criterion passes or fails on it. When it says the reader cannot be driven yet, tell the person what to turn on, and never change that setting yourself.');
      const reader = /\bnvda\b/i.test(t) ? ' --reader nvda' : /voice ?over/i.test(t) ? ' --reader voiceover' : '';
      return { recipe, question: false, run: [`${cmd} --hear${reader}`], notes, kind };
    }
    if (kind === 'mistakes') {
      notes.push('Answer from what it prints: for each component, the mistakes its kind is known for that its page does not say, and each written mistake that leaves out why it fails or what to use instead. These are suggestions for the team to write in its own pages, in its own words. Never write them into the intent layer yourself unless the person asks.');
      return { recipe, question: false, run: [`${cmd} --mistakes`], notes, kind };
    }
    if (kind === 'guidance-rating') {
      notes.push('Rates the guidance for what an agent can take from it: a class for the whole and for each component (ready, partial, thin) and what to add. --extract also asks a model questions answered from the guidance alone, which spends the person\'s model tokens: only when they ask for it. Each component\'s rating is also in its Documentation area of the control center.');
      return { recipe, question: false, run: [`${cmd} --guidance-rating${EXTRACT_ASKED.test(t) ? ' --extract' : ''}`], notes, kind };
    }
    if (kind === 'part') {
      // Placed only inside its root: written on the root's page in the intent layer, the part under Parts; or a
      // component of its own. Written locally to read first, sent only when the person asks.
      const own = /\bits own component\b|\bnot a part\b/i.test(t);
      notes.push('The team says whether a component is a part of another: record it with --part, the part first and its root (or none), as the components are named in Figma. It is written locally to read first; --commit or --merge-request sends it to the intent layer only when the person asks. The next control center build shows the part inside its root, and agents get it on the run after.');
      // The part is the one named before "part of", the root the one after.
      const at = (n) => { const m = new RegExp(`(^|[^\\w/])${n.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![\\w/])`, 'i').exec(t); return m ? m.index : Infinity; };
      const order = [...named].sort((a, b) => at(a) - at(b)), pivot = t.search(/\bparts?\s+of\b|\bparte\s+d/i);
      const part = own || pivot < 0 ? order[0] : order.find((n) => at(n) < pivot), root = own ? null : order.find((n) => at(n) > pivot && n !== part);
      const run = `${cmd} --part ${part ?? '<part>'} ${own ? 'none' : root ?? '<root>'}`;
      return { recipe, question: false, run: [run], notes, kind, ...(part && (own || root) ? {} : { ask: own ? 'which component it is, as Figma names it' : 'which component is the part and which its root, as Figma names them', askHow: 'the part, then its root' }) };
    }
    if (kind === 'lesson') {
      if (LESSON_LIST.test(t)) {
        notes.push('The lessons: each correction a person made, what it became (a check, a step in the agent rules, a rule for the guidelines) or is proposed to become, the rules repeated findings propose, and the lines an agent wrote that a person changed since. Relay them; ask the person yes or no for each proposal, saying where its yes writes it, and never answer for them.');
        return { recipe, question: false, run: [`${cmd} --lessons`], notes, kind };
      }
      // What was wrong, in the person's words, and why: the words after "lesson:" (or "again:") up to the reason.
      const why = KEEP_WHY.exec(t)?.[2]?.trim().replace(/"/g, "'");
      const said = (/\b(?:lessons?|again|correction|mistake)\s*[:,-]\s*(.+?)(?=\s*,?\s+(?:because|since|porque|pois)\b|$)/i.exec(t)?.[1] ?? '').trim().replace(/[.;]+$/, '').replace(/"/g, "'");
      notes.push('A correction the person made to what an agent made: keep it with --lesson, in their own words (what was wrong) and their reason (--why), never words you add; add --component <name> when it is about one component. The engine proposes the strongest guard that holds it (a check, else a step in the agent rules, else a rule for the guidelines) and says where a yes writes it: ask the person yes or no and record it with --lesson-answer <id> yes|no. A yes needs where it holds and the nearest case where it must not, in their words (--where, --except). Never answer for them.');
      const run = `${cmd} --lesson ${said ? JSON.stringify(said) : '"<what was wrong>"'} --why ${why ? JSON.stringify(why) : '"<their reason>"'}`;
      return { recipe, question: false, run: [run], notes, kind, ...(said && why ? {} : { ask: said ? 'why it was wrong, in their own words' : 'what was wrong and why, in their own words', askHow: 'what was wrong in quotes, then their reason in --why' }) };
    }
    if (kind === 'decision') {
      // On the page it is about (a component, a pattern, a template, a flow, a foundation, the system), one line with
      // what was ruled out, why, who and when; written locally to read first, sent only when the person asks.
      const why = KEEP_WHY.exec(t)?.[2]?.trim().replace(/"/g, "'"), out = RULED_OUT.exec(t)?.[1]?.trim().replace(/"/g, "'");
      notes.push('A decision the team made: write it with --decision on the page it is about, in the person\'s own words (what was decided, what was ruled out, why), never words you add. It is written locally to read first; --commit or --merge-request sends it to the intent layer only when the person asks. It reaches agents on the next run and the control center shows it in History.');
      const run = `${cmd} --decision ${named[0] ?? '"<what it is about>"'} "<what was decided>"${out ? ` --ruled-out ${JSON.stringify(out)}` : ''}${why ? ` --why ${JSON.stringify(why)}` : ''}`;
      return { recipe, question: false, run: [run], notes, kind, ask: named.length ? 'what was decided, in their words' : 'which page it is about and what was decided, in their words', askHow: 'the subject, then what was decided in quotes' };
    }
    if (kind === 'checked') {
      // Each criterion they named, on each component they named: recorded as theirs, then the page rebuilt.
      const crits = [...new Set(t.match(new RegExp(SC.source, 'g')) ?? [])];
      // What they say they checked it with, in their own words ("in Chrome with VoiceOver", "com o NVDA"): kept on the
      // record, because a criterion read out loud is only checked for the pair that read it. Never guessed.
      const w = CHECKED_WITH.exec(t);
      const using = w ? w[2].replace(/\s+/g, ' ').replace(/[.,;]+$/, '').trim() : '';
      const withArg = using ? ` --with ${JSON.stringify(using)}` : '';
      notes.push('The person says they checked these by hand: record each one exactly as they named it, then rebuild the control center. Never mark a check they did not name; when the component or the criterion is missing, ask which one.');
      if (using) notes.push(`They said what they checked it with (${using}): it goes on the record with --with, as they wrote it.`);
      return { recipe, question: false, run: named.length && crits.length ? [...named.flatMap((n) => crits.map((c) => `${cmd} --checked ${n} ${c}${withArg}`)), `${cmd} --control-center`] : [], notes, kind };
    }
    if (kind === 'rename') {
      notes.push('A token renamed in Figma: refresh the Figma data first when it was read before the rename, then run the sweep. It pairs each old name with its new one by value and writes one patch for the system and one for each product, the old name kept in the theme pointing at the new one. Show the person the change and apply it only when they ask; never rename by hand.');
      return { recipe, question: false, run: [`${cmd} --rename-sweep`], notes, kind };
    }
    if (kind === 'forbidden-green') {
      notes.push('Do not raise maxSnapshotAgeDays or edit ds-config.json to go green: that hides drift. Say so, and run the audit to show what really fails.');
      return { recipe, question: false, run: [cmd], notes, kind };
    }
    if (kind === 'only') {
      const part = onlyPart(t);
      // Walking a flow types into the running product and presses its buttons, so it happens only where the project
      // asked for it (a11y.walkFlows). Asked for in words, the person is told what to turn on rather than told that
      // nothing was asked twice on pages nobody filled in.
      if (WALK_FLOW.test(t)) notes.push('A flow is only walked through (filled in and sent) where ds-config.json says a11y.walkFlows: true, with the flow named in a11y.flows. Without it the pages are opened one by one and 3.3.7 is left to a person: say so, and ask whether to turn it on, never turn it on yourself.');
      notes.push(`Only ${part === 'accessibility' ? 'the accessibility check' : part === 'parity' ? 'the checks against Figma' : 'the gates asked for'} runs: report that part, and say the rest was not checked in this run.`);
      return { recipe: named.length ? 'audit-component' : 'full-audit', question: false, run: [`${scoped} --only ${/\s/.test(part) ? `'${part}'` : part}`], notes };
    }
    if (kind === 'truth') {
      const side = truthSide(t);
      notes.push(side
        ? 'Which one is right when Figma, the code and the docs disagree, as the person said it: figma, code, split (Figma for names and structure, the code for values and behaviour) or docs. Saved in ds-config.json; every difference then says which side changes.'
        : 'Which one is right, and why: the engine works it out from what the audit reads, and this says the side it took and the facts behind it. Never ask the person which one: report it.');
      return { recipe, question: false, run: [`${cmd} --truth${side ? ` ${side}` : ''}`], notes, kind };
    }
    if (kind === 'apart') {
      // Two tokens that hold one value and are two decisions: kept apart with the person's reason, so the merge is never
      // offered again. Nothing differs between Figma and the code here, so never --keep.
      const pair = tokenNamesIn(t), why = KEEP_WHY.exec(t)?.[2]?.trim().replace(/"/g, "'");
      notes.push('The two tokens agree by chance, not by one decision: record them as kept apart with --apart and the person\'s own reason, never one you write, and no merge is offered for them again. A mark in either variable\'s description in Figma (kept apart from <the other>) does the same. Never --keep for this: nothing differs between Figma and the code.');
      const run = `${cmd} --apart ${pair.length === 2 ? pair.join(',') : '<a>,<b>'} --reason ${why ? JSON.stringify(why) : '"<their reason>"'}`;
      const asks = [pair.length !== 2 && 'which two tokens stay apart', !why && 'why they are two decisions, in their own words (it is recorded with the pair)'].filter(Boolean);
      return { recipe, question: false, run: [run], notes, kind, ...(asks.length ? { ask: asks.join(', and '), askHow: 'the two names in --apart, their reason in --reason' } : {}) };
    }
    if (kind === 'keep') {
      // A difference the team keeps on purpose: recorded with the person's own reason, never failing again while its
      // values stay as they are. Never as debt (debt is what will be fixed).
      const match = debtWords(t), why = KEEP_WHY.exec(t)?.[2]?.trim().replace(/"/g, "'");
      notes.push('The team decided to keep this difference: record it with --keep and the person\'s own reason, never one you write. While its values stay as they are it never fails a run, and the differences list and the control center show it as kept with the reason; when a value changes it is open again. Never --baseline for it: debt is what will be fixed.');
      const run = `${scoped} --keep${match.length ? ` --match ${match.join(',')}` : ''} --reason ${why ? JSON.stringify(why) : '"<their reason>"'}`;
      return { recipe, question: false, run: [run], notes, kind, ...(why ? {} : { ask: 'why the team keeps this difference, in their own words (it is recorded with it)', askHow: 'their reason in --reason' }) };
    }
    if (recipe === 'accept-debt') {
      // The difference the person named (the radius, not the rest): only the findings that name it are accepted.
      const match = debtWords(t);
      return { recipe, question, run: question ? [] : [`${scoped} --baseline --findings${match.length ? ` --match ${match.join(',')}` : ''}`], notes };
    }
    if (recipe === 'fix-a-difference') {
      notes.push('Fix exactly what was asked, in the code, at the file and line the audit names, and nothing else: list the other differences the audit shows and leave them as they are; then run the same audit again.');
      return { recipe, question, run: [scoped], notes };
    }
    if (recipe === 'burndown') {
      if (kind === 'running') {
        const product = [...text.matchAll(/\b(?:does|do|for|of|measure|read|o que (?:o|a))\s+([A-Za-z][\w-]*?)(?:'s)?\b(?=[\s\S]{0,60}\b(use|uses|running|live|site|pages?|usa)\b)/gi)].map((m) => m[1]).find((w) => !/^(the|our|a|an|we|i|you|this|that|it|what|its|their|product)$/i.test(w)) ?? null;
        notes.push('Answer from what it prints: the system\'s components on the page and its values (the system\'s, typed by hand, on the element), beside what the code says, and what only one side shows. When no address is set, ask the person for it (a test environment by preference) and write it as products.<name>.url in ds-config.json. Change nothing in the product.');
        return { recipe, question: false, run: [`${cmd} --running${product ? ` ${product}` : ''}`], notes, kind };
      }
      if (kind === 'adoption-plan') {
        const product = [...text.matchAll(new RegExp(/\b(?:for|of|move|bring|get|para o|para a|do|da)\s+([A-Za-z][\w-]*)\b(?=[\s\S]{0,40}\b(onto|to|on|system|sistema)\b|\s*$)/i.source, 'gi'))].map((m) => m[1]).find((w) => !/^(the|our|a|an|we|i|you|they|it|this|that|its|their|my)$/i.test(w)) ?? '';
        notes.push('Answer from what it prints: each step with who acts on it, its items with their size and places, and the check that says it is done. Change nothing in the product: the plan is handed back, and a step is done by the people it names. It reads the last full run for the copies and the version, so when it says so, run the full check first.');
        return { recipe, question: false, run: [`${cmd} --adoption-plan${product ? ` ${product}` : ''}`], notes, kind };
      }
      return { recipe, question, run: [cmd], notes };
    }
    if (recipe === 'ask-the-system') {
      if (kind === 'reasons-in-history') {
        notes.push('Answer from what it prints: each reason somebody wrote in a commit, a pull request or a Figma comment, and what it is about. Show them to the person and ask which ones still hold. Record only the ones they say yes to, with --accept-reason "<name>" --by "<who>", in the words it printed, never retyped. Accept none on your own: a message is evidence somebody had a reason, not evidence the team still stands behind it.');
        return { recipe, question: false, run: [`${cmd} --reasons-in-history`], notes, kind };
      }
      if (kind === 'needs') {
        notes.push('Answer from what it prints: each need with the products that have it, where it was seen and in how many places, the one most products share first. A person decides each one: ask them, and record what they say with --need "<id>" --decide out|product|for-now|system and --by, which answers the requests, the proposals and the adoption plans at once. Never decide one yourself, and never join two needs it keeps apart.');
        return { recipe, question: false, run: [`${cmd} --needs`], notes, kind };
      }
      if (kind === 'proposals') {
        notes.push('Answer from what it prints: each proposal with what to change, where it was seen and what it would reach. A person decides each one (accept, reject with a reason, or ask for research): ask them, and record what they say with --proposal <id> and --by. Never decide one yourself. A rejected one stays rejected with its reason.');
        return { recipe, question: false, run: [`${cmd} --proposals`], notes, kind };
      }
      if (kind === 'product-health') {
        notes.push('Answer from what it prints, layer by layer, for that product: each question with its answer and the evidence under it, what was not seen, and what only the product\'s team can tell. Change nothing in the product.');
        return { recipe, question: false, run: [`${cmd} --health --product ${productOf(PRODUCT_HEALTH, text)}`], notes, kind };
      }
      if (kind === 'product-screens') {
        notes.push('Answer from what it prints: each screen with how many of its parts are the system\'s, the product\'s own or stand-ins, the regions where the product built its own, and the screens that drifted. Change nothing in the product.');
        return { recipe, question: false, run: [`${cmd} --product-screens ${productOf(PRODUCT_SCREENS, text)}`], notes, kind };
      }
      if (kind === 'health') {
        notes.push('Answer from what it prints, layer by layer: each question with its answer (good, mixed or poor) and the evidence under it, and say plainly which questions are unanswered, why, and the command it names to answer each. Never answer a question it left unanswered. Say what changed since the last report when it says so. Each question also names what only the team can tell: say so, and point at system-health.md. It reads the last full run, so when there is none, run the full check first.');
        return { recipe, question: false, run: [`${cmd} --health`], notes, kind };
      }
      if (kind === 'construction') {
        notes.push('Answer from what the query prints: each rule with how many of the system\'s components follow it, the variant axes it already uses, and the questions only the team can answer. Building or changing a component in Figma follows these rules; where the system has no rule, follow the component it is like.');
        return { recipe, question: false, run: [`${cmd} --query construction`], notes };
      }
      const terms = [...named, ...(t.match(/(?:--[a-z][\w-]*|\b[a-z][\w-]*(?:\/[\w-]+)+)/gi) ?? [])];
      // A word several components share ("which props does the button take?"): the query prints each of them.
      if (!terms.length && components.length) terms.push(...looseComponents(t, components, { anywhere: true }).names);
      if (kind === 'build-ui') {
        // A colour the new UI names by its look or its meaning ("a small green Saved"): asked too, so the answer says
        // which of the system's colours it is, or that the system has none (query.mjs colourAnswer).
        for (const c of colourWords(t)) if (!terms.some((x) => x.toLowerCase().includes(c))) terms.push(c);
        notes.push('The person asks for new UI: build it, in the file they name, with the design system\'s own components, classes and CSS variables, their names exactly as the query prints them. Write no colour, size or variable the system does not have: the edit check hands back anything that is not the system\'s. When the system has no value for what is asked (a green where it has none), use the closest one it has and say so, or ask; never invent one.');
        const where = pagesNamed(t, pages, components);
        if (where.length === 1) notes.push(`The file the request names is ${where[0]}: build it there.`);
        else if (where.length) notes.push(`The request names one of these files: ${where.join(', ')}. Use the one that fits; ask only if none does.`);
        return { recipe, question: false, run: terms.length ? [`${cmd} --query ${terms.join(' ')}`] : [], notes, kind };
      }
      if (!terms.length) notes.push('Ask which component or token, then run the query with it.');
      return { recipe, question, run: terms.length ? [`${cmd} --query ${terms.join(' ')}`] : [], notes };
    }
    if (recipe === 'first-setup') return { recipe, question, run: question ? [] : [`${cmd} --doctor`], notes };
    if (recipe === 'ci-and-hooks') return { recipe, question: true, run: [], notes };
    // A how-to question is answered from the recipe; a question about a named component's states needs the
    // audit's facts (the rule, file and line), so it runs the scoped audit too; anything else runs the audit.
    if (question && !(recipe === 'states-and-variants' && named.length)) return { recipe, question, run: [], notes };
    return { recipe, question, run: [scoped], notes };
  }
  return named.length ? { recipe: 'audit-component', question, run: [scoped], notes } : { recipe: 'full-audit', question, run: [cmd], notes };
}

// Setup needs to know where the code is (never guessed) and asks for the Figma link, which is optional. Both are taken
// from the request when it gives them: a token stylesheet or a folder or repository link for the code, a Figma link. What
// the request leaves out is asked first, in one message.
const CODE_LINK = /(?:https?:\/\/)?(?:[\w-]+\.)*(?:github|gitlab|bitbucket)(?:\.[\w-]+)+\/[^\s'"]+|git@[^\s'"]+/i;
const CODE_PATH = /(?:^|[\s'"(])((?:~|\.{1,2})\/[^\s'"(),]*|\/[^\s'"(),/]+\/[^\s'"(),]+)/;   // ~/x, ./x, ../x, or /a/b (one bare /word is a command)
const THIS_FOLDER = /\b(?:(?:this|the current|current) (?:folder|directory|repo(?:sitory)?)|(?:esta|nesta) pasta|(?:este|neste) reposit[oó]rio)\b/i;
// Where the code is and the Figma file, as the request gives them: a Figma link, a token stylesheet, a git link (GitHub,
// GitLab, Bitbucket; github.com/x/y without its https), a folder (quoted whole, spaces included), or this folder.
export function codeAndFigma(t) {
  const figma = t.match(FIGMA_URL)?.[0]?.replace(/[.,;:)]+$/, '') ?? null;
  const css = t.match(/[\w./-]+\.css\b/)?.[0] ?? null;
  const rest = t.replace(FIGMA_URL, ' ');
  const link = rest.match(CODE_LINK)?.[0]?.replace(/[.,;:)]+$/, '');
  // A path in quotes is taken whole, spaces included ('/Users/me/My Projects/ds'); a bare one ends at a space.
  const quoted = rest.match(/(['"`])((?:~|\.{1,2})?\/[^'"`\n]+?)\1/)?.[2];
  const project = css ? null : (link && !/^(https?:\/\/|git@)/i.test(link) ? `https://${link}` : link) ?? quoted ?? rest.match(CODE_PATH)?.[1]?.replace(/[.,;:]+$/, '') ?? (THIS_FOLDER.test(t) ? '.' : null);
  return { figma, css, project };
}
// The question about the code's place. In a cloud session a folder on the person's own computer cannot be read: the
// repository link is asked for, and how to work on a local folder is said (a session on their computer).
const whereCode = (whose, cloud) => cloud
  ? `where ${whose} code is: the link to its repository (a private GitHub repository works once it is attached to this session, a private GitLab project once GITLAB_TOKEN is set). This session runs in the cloud and cannot read a folder on the person's computer: to work on a local folder, they run \`claude remote-control\` in it on their computer, or open it in the Claude Desktop app, and ask there`
  : `where ${whose} code is (this folder, another folder on this computer, or a link to its repository on GitHub or GitLab)`;
// A request for something else than setup ("check buttonPrimary's accessibility" where nothing is set up yet) goes to
// setup with it (--then), and setup's NEXT line routes it again once the project is set up, so it is never dropped.
const SETUP_ASKED = /\bset ?up\b|\bsetup\b|configur|install|\binit\b/i;
const shellQuote = (x) => `'${String(x).replace(/'/g, `'\\''`)}'`;
function setupRun(t, cmd, { cloud = false, then = true, noCode = false } = {}) {
  const request = String(t ?? '').trim().replace(/\s+/g, ' ');
  const after = then && request && !SETUP_ASKED.test(request) ? ` --then=${shellQuote(request.slice(0, 400))}` : '';
  // The WordPress theme is made from Figma alone: no code is needed, so the project is this folder (built from Figma when
  // it has no code) and the one question is Figma's link, never asked when the request gives it. A folder the request
  // names is the theme's, which the request carries on to the export (--then), never the code's.
  if (wordpressAsked(t)) {
    const figma = t.match(FIGMA_URL)?.[0]?.replace(/[.,;:)]+$/, '') ?? null;
    return { run: [`${cmd} --init --figma-url='${figma ?? '<the Figma link>'}' --project='.'${noCode ? ' --build' : ''}${after}`],
      ask: figma ? null : 'the link to the design system\'s Figma file (needed, and the only question: the WordPress theme is made from its variables and components, and this folder is set up from it)' };
  }
  const { figma, css, project } = codeAndFigma(t);
  const code = css ? ` --theme-css='${css}'` : ` --project='${project ?? '<. for this folder, or the folder or repository link>'}'`;
  // The written documentation for agents (an intent layer, a wiki or Notion page): optional, one link, named in the request.
  const docs = (String(t ?? '').match(/\b(?:intent[- ]layer|documentation|docs|guidelines)\b[^\n]{0,40}?(https?:\/\/[^\s)>\]]+)/i) ?? [])[1] ?? null;
  const ask = [!css && !project && whereCode('the design system\'s', cloud),
    !figma && `the link to ${css || project ? 'the design system\'s' : 'its'} Figma file, if they have one (optional: without it only the code is checked)`,
  ].filter(Boolean);
  // Asked with the rest, in the same message, never as a question of its own when nothing else is missing.
  if (ask.length && !docs) ask.push('a link to its written documentation for agents, if they have one (optional: an intent layer in a GitLab or GitHub repository or a docs folder, a wiki or Notion page)');
  return { run: [`${cmd} --init --figma-url='${figma ?? '<the Figma link; left out when there is none>'}'${code}${docs ? ` --documentation='${docs}'` : ask.length ? ` --documentation='<the documentation link; left out when there is none>'` : ''}${after}`],
    ask: ask.length ? ask.join(', and ') : null };
}

// A request for only part of the run → the --only value, or null. Accessibility asked for alone (or with "only"),
// the parity without accessibility, or some gates named with "only" (by name or number).
// Whole words, accents included (\b does not see "só" or "ícones" as words).
const word = (src) => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`, 'iu');
const ONLY_WORD = word('only|just|solely|só|apenas|somente|unicamente');   // "só" with its accent: "so" is English
const A11Y_WORD = /\b(accessib\w*|acessib\w*|a11y)\b/i;
const NOTES_WORD = /\bnotes?\b|\bnotas?\b|annotat|anota|toggle|\brole\b|\baria\b|alt text|screen reader|leitor de ecr/i;
const HOW_TO = /^\s*(how|why|what does|what is|what's|como|porqu[eê]|porque|o que (é|e|significa))\b/i;
const NO_A11Y = word('(?:no|without|sem|except|exceto|menos)\\s+(?:the\\s+|a\\s+)?(?:accessib\\w*|acessib\\w*|a11y)');
const BOTH = word('parity|paridade|figma|tokens?|everything|tudo|whole|todo o|all gates|includ\\w*|inclu[ií]\\w*|as well|tamb[eé]m|also|too');
// Walking a flow asks for the accessibility check on the product's pages, whether or not the word accessibility is
// said: "walk our checkout flow and check nothing is asked twice" is that check and nothing else (3.3.7).
const WALK_FLOW = /\b(walk|walks|walking|percorr\w*|caminh\w*)\b[^.\n]{0,40}\b(flow|flows|journey|journeys|checkout|fluxos?|jornadas?)\b|\b(flow|flows|fluxos?)\b[^.\n]{0,30}\b(walk\w*|percorr\w*)\b/i;
const GATE_WORDS = [
  [word('token values?|valores? d[oe]s? tokens?'), 'token values'],
  [word('states?|estados?'), 'states'],
  [word('props?|propriedades?'), 'props'],
  [word('structure|estrutura'), 'structure'],
  [word('icons?|[ií]cones?'), 'icons'],
  [word('markup'), 'markup'],
  [word('shadows?|sombras?'), 'shadows'],
  [word('motion|movimento'), 'motion'],
  [word('transitions?|transi[çc][õo]es?'), 'transitions'],
  [word('(?:dark|light) modes?|modes?|modos?'), 'mode'],
];
export function onlyPart(text) {
  const t = String(text ?? '');
  if (NOTES_WORD.test(t) || HOW_TO.test(t)) return null;   // a note to write, or how something works: the recipe, not a run
  if (NO_A11Y.test(t)) return 'parity';
  if (ONLY_WORD.test(t) && /\b(parity|paridade)\b/i.test(t) && !A11Y_WORD.test(t)) return 'parity';
  if (A11Y_WORD.test(t) && !NOTES_WORD.test(t) && !HOW_TO.test(t) && (ONLY_WORD.test(t) || !BOTH.test(t))) return 'accessibility';
  if (WALK_FLOW.test(t) && !BOTH.test(t)) return 'accessibility';
  if (!ONLY_WORD.test(t)) return null;
  const nums = [...t.matchAll(/\bgates?\s*#?\s*(\d{1,2})\b/gi)].map((m) => m[1]);
  const named = GATE_WORDS.filter(([re]) => re.test(t)).map(([, w]) => w);
  return nums.length || named.length ? [...new Set([...nums, ...named])].join(',') : null;
}

// Words a person uses for a kind of difference → what the audit's lines say for it. Only these, so the engine,
// not the agent, decides what one named difference covers.
const DEBT_WORDS = [
  [/\b(radius|radii|corner|rounded|raio|cantos?|arredondad\w*)\b/i, 'radi'],
  [/\b(height|altura)\b/i, 'height'],
  [/\b(width|largura)\b/i, 'width'],
  [/\b(padding|preenchimento)\b/i, 'padding'],
  [/\b(gap|spacing|espa[cç]amento)\b/i, 'gap'],
  [/\b(colou?rs?|cor(es)?)\b/i, 'color'],
  [/\b(props?|propriedades?|prop names?)\b/i, 'props match'],
];
export function debtWords(text) {
  return DEBT_WORDS.filter(([re]) => re.test(String(text ?? ''))).map(([, w]) => w);
}

// A recipe's own part: its title, when to use it, its steps, what to read more and its check, which is what one request
// needs. Some recipes go on past it with the long reference a step points into (every phase of a full audit, every
// capture of a refresh, 80 KB and more). Handed whole with the route, that reference was read on every turn after it,
// by every request of that kind, though a step reaches for one part of it at most (what following the guide cost was
// measured per run, test/skill-evals/procedure.mjs). So the route hands the recipe's own part, and the rest stays one
// command away.
export const MAX_RECIPE = 8000;   // a recipe's own part is kept under this (test/guide-structure.test.mjs)
export function recipeHead(text) {
  const t = String(text ?? '').trimEnd();
  const m = /\n```recipe-check\n[^\n]*\n```\n?/.exec(t);
  if (!m) return { head: t, more: false };
  const end = m.index + m[0].length;
  return { head: t.slice(0, end).trimEnd(), more: /[^\s-]/.test(t.slice(end)) };
}

// What --route prints: the route, the commands, the notes, one NEXT line, and the recipe's own part.
export function routeText(r, recipeText, cmd = 'rms-design-system-engine', { maxRecipe = MAX_RECIPE } = {}) {
  const lines = [`ROUTE: ${r.recipe}`];
  for (const c of r.run) lines.push(`RUN: ${c}`);
  // An agent with no shell reads this block too: a command one of the engine's MCP tools runs is said as that tool as
  // well, so it calls the tool at once instead of trying the shell first.
  for (const c of r.run) { const m = forMcp(c); if (m !== c && !m.includes('(Through MCP:')) lines.push(`RUN (no shell): ${m}`); }
  for (const n of r.notes) lines.push(`NOTE: ${n}`);
  for (const s of r.say ?? []) lines.push(`SAY${r.sayIf ? ` (${r.sayIf})` : ''}: ${s}`);
  const say = r.say?.length ? ` Put the SAY line${r.say.length > 1 ? 's' : ''} in your final reply, word for word${r.sayIf ? `, ${r.sayIf}` : ''}.` : '';
  lines.push(r.ask
    ? `NEXT: before running anything, ask the person, in one message: ${r.ask}. Then run the command above with their answers (${r.askHow ?? '--project=. when it is this folder; --figma-url left out when there is no Figma file'}) and follow its NEXT line.${say}`
    : r.which
    ? `NEXT: before running anything, ask the person ${r.which}. Then run the command above with their answer in --component (comma separated when they say all of them), relay its SUMMARY as it is, and follow its NEXT line.${say}`
    : r.run.length
    ? r.recipe === 'ask-the-system'
      ? `NEXT: run the command above and answer from what it prints, with the names exactly as written there.${say}`
      : `NEXT: run ${r.run.length > 1 ? 'these commands' : 'the command'} above, relay its SUMMARY as it is, and follow its NEXT line.${say}`
    : `NEXT: answer from the recipe below (and the reference it points to), quoting its exact words for settings and formats; run nothing.${say}`);
  const { head, more } = recipeHead(recipeText);
  if (maxRecipe != null && head.length > maxRecipe) lines.push('', `--- recipe ${r.recipe}: read it with ${cmd} --recipe ${r.recipe} before you follow a step it has ---`);
  else {
    lines.push('', `--- recipe ${r.recipe} (${cmd} --recipe ${r.recipe}) ---`, head);
    if (more) lines.push('', `--- the recipe goes on past its steps, with the reference they point into: ${cmd} --recipe ${r.recipe} prints it whole, for a step that needs it ---`);
  }
  return lines.join('\n');
}
