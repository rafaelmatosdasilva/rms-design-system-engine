// compiler-props.mjs - the props of a component whose type leaves the project, as the project's own TypeScript says them.
//
// A props type that builds on a library's cannot be read from the project's files: the compiler the project already has
// follows it into the package's declarations, as the editor of whoever writes the component does. It is only asked where
// the reading of the files stopped (prop-reach.mjs), once for the whole system, and never added as a dependency.
//
//   propAsker(ROOT, ts, { files }) → ask(file, text, name, { handed }) → { props, elements, without, names, why } | null
//     props      Map(name → fact) every prop of the type, its options, whether it must be given, what it is for
//     elements   the HTML elements whose attributes are among them, said by name and not listed one by one
//     without    those attributes the type leaves out
//     names      what the outside components a Vue file hands the rest to take (handed: their tags)
//     why        what even the compiler could not follow (a package that is not installed), null when nothing
//     null       nothing to ask about in that file
//   files: () → the system's component files, read in one program at the first question
// Reads files, writes none, runs none of the project's code.

import { dirname, resolve, extname, join, relative } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { norm } from './component-source.mjs';
import { classComponentApi, classKind } from './class-components.mjs';
import { codeHolds } from './prop-holds.mjs';
import { elementTakes } from './open-lists.mjs';
import { elementOfType } from './prop-reach.mjs';
import { slashed } from './shown-path.mjs';
import { retiredValuesOf, retirementOf } from './retired-props.mjs';

const canAsk = (ts) => Boolean(ts?.createProgram && ts?.createCompilerHost && ts?.TypeFlags);
// Where a framework or the browser declares its own: what comes from there is an element's, never the library's.
const PLATFORM = /\/node_modules\/(?:@types\/react(?:-dom)?|react|csstype|@vue\/[\w-]+|vue|typescript|lit|lit-element|lit-html|@lit\/[\w-]+|@angular\/core)\/|\/lib\.[\w.]+\.d\.ts$/;
const scripts = (text) => [...String(text).matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1]).join('\n');

export function propAsker(ROOT, ts, { files = () => [] } = {}) {
  if (!canAsk(ts)) return null;
  let made = null;
  const sources = new Map();
  // A Vue file is read as the script it holds, under a name the compiler finds by itself when another file imports it.
  const asked = (f) => (extname(f) === '.vue' ? `${f}.ts` : f);
  const program = (roots) => {
    const options = optionsOf(ts, ROOT), host = ts.createCompilerHost(options, true);
    const vueOf = (f) => (/\.vue\.ts$/.test(f) && !existsSync(f) ? f.slice(0, -3) : null);
    const exists = host.fileExists.bind(host), read = host.readFile.bind(host);
    host.fileExists = (f) => { const v = vueOf(f); return v ? existsSync(v) : exists(f); };
    host.readFile = (f) => { const v = vueOf(f); if (!v) return read(f); try { return scripts(readFileSync(v, 'utf8')); } catch { return undefined; } };
    host.getSourceFile = (f, target) => {
      if (!sources.has(f)) { const t = host.readFile(f); sources.set(f, t === undefined ? undefined : ts.createSourceFile(f, t, target, true)); }
      return sources.get(f);
    };
    host.writeFile = () => {};
    const p = ts.createProgram({ rootNames: roots.map(asked), options, host });
    return { p, checker: p.getTypeChecker(), roots: new Set(roots) };
  };
  return (file, text, name, { handed = [] } = {}) => {
    const at = resolve(ROOT, file);
    if (!/\.(?:[mc]?[jt]sx?|vue)$/.test(at)) return null;
    if (!made?.roots.has(at)) { const all = made ? [...made.roots] : files().map((f) => resolve(ROOT, f)).filter((f) => /\.(?:[mc]?[jt]sx?|vue)$/.test(f)); made = program([...new Set([...all, at])]); }
    const sf = made.p.getSourceFile(asked(at)) ?? made.p.getSourceFile(slashed(asked(at)));
    if (!sf) return null;
    const q = { ts, checker: made.checker, sf, file: at };
    return classKind(at, text) ? classProps(q, text) : extname(at) === '.vue' ? vueProps(q, handed) : reactProps(q, name);
  };
}

// The project's own settings, so its path names lead where they do for it, reading declarations and writing nothing.
function optionsOf(ts, ROOT) {
  let found = {};
  const open = (f, depth = 0) => {
    const { config } = ts.readConfigFile(f, ts.sys.readFile);
    if (!config) return {};
    // A config that only points at others (an app's, its tools'): the first that says how the code is read.
    if (Array.isArray(config.references) && !config.compilerOptions?.paths && (config.files?.length === 0 || !config.compilerOptions) && depth < 2) {
      for (const r of config.references) { const p = resolve(dirname(f), r.path ?? ''), next = /\.json$/.test(p) ? p : join(p, 'tsconfig.json'); if (existsSync(next) && !/node|test|spec/i.test(relative(dirname(f), next))) return open(next, depth + 1); }
    }
    return ts.parseJsonConfigFileContent({ ...config, files: [], include: [], references: undefined }, ts.sys, dirname(f)).options;
  };
  try { const f = [join(ROOT, 'tsconfig.json'), join(ROOT, 'jsconfig.json')].find((x) => existsSync(x)) ?? ts.findConfigFile(ROOT, ts.sys.fileExists); if (f) found = open(f); } catch { /* as with none */ }
  const { configFilePath: _, composite: _c, incremental: _i, tsBuildInfoFile: _t, declaration: _d, declarationMap: _m, emitDeclarationOnly: _e, ...kept } = found;
  const bundler = ts.ModuleResolutionKind.Bundler ?? ts.ModuleResolutionKind.NodeJs;
  return {
    ...kept, noEmit: true, allowJs: true, checkJs: false, skipLibCheck: true, strict: true, exactOptionalPropertyTypes: false,
    target: kept.target ?? ts.ScriptTarget.ESNext, jsx: kept.jsx ?? ts.JsxEmit.Preserve, module: kept.moduleResolution == null ? ts.ModuleKind.ESNext : kept.module ?? ts.ModuleKind.ESNext, moduleResolution: kept.moduleResolution ?? bundler,
    types: existsSync(join(ROOT, 'node_modules', '@types', 'react')) ? ['react'] : [],
  };
}

const isAny = (ts, t) => !!(t.flags & ts.TypeFlags.Any);
// What a type is made of, followed through each part that adds props: the first name the compiler could not find.
function missingIn({ ts, checker }, start) {
  const seen = new Set();
  const look = (node) => {
    if (!node || seen.has(node)) return null;
    seen.add(node);
    if (ts.isParenthesizedTypeNode(node)) return look(node.type);
    if (ts.isIntersectionTypeNode(node) || ts.isUnionTypeNode(node)) return first(node.types);
    if (ts.isTypeReferenceNode(node) || ts.isExpressionWithTypeArguments(node)) {
      const name = node.typeName ?? node.expression, said = name.getText().split('.').pop();
      let sym = checker.getSymbolAtLocation(name);
      if (sym && sym.flags & ts.SymbolFlags.Alias) sym = checker.getAliasedSymbol(sym);
      for (const d of sym?.declarations ?? []) {
        if (PLATFORM.test(slashed(d.getSourceFile().fileName))) continue;
        const inner = ts.isInterfaceDeclaration(d) ? first((d.heritageClauses ?? []).flatMap((h) => [...h.types])) : ts.isTypeAliasDeclaration(d) ? look(d.type) : null;
        if (inner) return inner;
      }
      // Found nowhere: said by its own name, once the types it is made of have been looked at.
      if (isAny(ts, checker.getTypeFromTypeNode(node))) return first(node.typeArguments ?? []) ?? `it takes in ${name.getText()}, which could not be found`;
      return /^(?:Omit|Pick|Partial|Required|Readonly|PropsWith\w+|DistributiveOmit)$/.test(said) ? look(node.typeArguments?.[0]) : null;
    }
    return null;
  };
  const first = (nodes) => { for (const n of nodes) { const x = look(n); if (x) return x; } return null; };
  return look(start);
}

// One prop's type, as the engine keeps one.
function factOf({ ts, checker, sf }, symbols, everywhere) {
  const F = ts.TypeFlags, e = {}, options = [], open = new Set(), kinds = new Set();
  const types = symbols.map((s) => checker.getTypeOfSymbolAtLocation(s, sf)), texts = [];
  for (const type of types) {
    const t = checker.getNonNullableType(type), parts = t.isUnion() ? t.types : [t];
    texts.push(checker.typeToString(t, undefined, ts.TypeFormatFlags.NoTruncation));
    for (const p of parts) {
      if (p.flags & (F.Undefined | F.Null | F.Void | F.Never)) continue;
      if (p.isStringLiteral()) { options.push(p.value); kinds.add('string'); }
      else if (p.flags & F.StringLike || (p.isIntersection() && p.types.some((x) => x.flags & F.StringLike))) { open.add('text'); kinds.add('string'); }
      else if (p.flags & F.NumberLike) { open.add('number'); kinds.add('number'); }
      else if (p.flags & F.BooleanLike) { open.add('boolean'); kinds.add('boolean'); }
      else if (p.flags & (F.Any | F.Unknown)) { for (const k of ['text', 'number', 'boolean', 'object']) open.add(k); kinds.add('any'); }
      else { open.add('object'); kinds.add(p.getCallSignatures?.().length ? 'function' : checker.isArrayType?.(p) ? 'array' : 'object'); }
    }
  }
  const text = [...new Set(texts)].join(' | ');
  if (new Set(options).size >= 2) { e.options = [...new Set(options)]; if (open.size) e.open = [...open]; }
  else if (kinds.size === 1 && !kinds.has('any') && !kinds.has('object')) e.type = [...kinds][0];
  const holds = e.options ? null : codeHolds(text); if (holds) e.holds = holds;
  e.required = everywhere && symbols.every((s) => !(s.flags & ts.SymbolFlags.Optional));
  const said = ts.displayPartsToString(symbols[0].getDocumentationComment(checker)).replace(/\s+/g, ' ').trim();
  if (said) e.description = said;
  const tag = symbols.flatMap((s) => s.getJsDocTags?.(checker) ?? []).find((t) => t.name === 'deprecated');
  if (tag) e.retired = retirementOf(typeof tag.text === 'string' ? tag.text : ts.displayPartsToString(tag.text));
  const at = symbols[0].declarations?.[0], from = e.options && at?.type && at.getSourceFile?.();
  const left = from && retiredValuesOf(e.options, { type: at.type.getText(), text: from.text, file: from.fileName }); if (left) e.retiredValues = left;
  return e;
}

// Every prop of a props type: those of each member of a union, an element's own attributes said by the element.
function propsOfType(q, type, start = null) {
  const { ts, checker } = q;
  if (isAny(ts, type) || type.flags & ts.TypeFlags.Unknown) return { props: new Map(), elements: [], without: [], why: (start && missingIn(q, start)) ?? 'its props type could not be followed' };
  const members = type.isUnion() ? type.types.filter((t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null))) : [type];
  const by = new Map(), elements = new Set(), names = new Set();
  for (const m of members) for (const s of checker.getPropertiesOfType(m)) {
    const name = s.getName();
    names.add(name);
    const from = (s.declarations ?? []).filter((d) => PLATFORM.test(slashed(d.getSourceFile().fileName)));
    // A platform's own type may be one the project adds to (declare module 'react'): its name says whose attributes they are.
    if (from.length && from.length === s.declarations.length) { const e = from.map((d) => elementOfType(d.parent?.name?.text ?? '')).find(Boolean); if (e) elements.add(e); else if (!/^(?:key|ref|children)$/.test(name)) by.set(name, [...(by.get(name) ?? []), s]); continue; }
    if (/^__@|^\$/.test(name)) continue;
    by.set(name, [...(by.get(name) ?? []), s]);
  }
  const props = new Map([...by].map(([n, list]) => [n, factOf(q, list, list.length === members.length)]));
  if (elements.size > 1) elements.delete('every');
  // An attribute the type leaves out: one its element is known to take, that is not among the names.
  const low = new Set([...names].map(norm)), without = elements.size ? leftOut(start, ts).filter((n) => !low.has(norm(n)) && [...elements].some((e) => elementTakes(e, n))) : [];
  const index = members.some((m) => checker.getIndexInfosOfType?.(m)?.length);
  return { props, elements: [...elements], without, why: (start && missingIn(q, start)) ?? (index ? 'its props type takes any name' : null) };
}
// The names every Omit in a type leaves out, through the types it names in the same file.
function leftOut(node, ts) {
  const out = new Set(), seen = new Set();
  const look = (n) => {
    if (!n || seen.has(n)) return;
    seen.add(n);
    if (ts.isTypeReferenceNode(n) || ts.isExpressionWithTypeArguments(n)) {
      const name = (n.typeName ?? n.expression).getText();
      if (/Omit$/.test(name) && n.typeArguments?.[1]) for (const m of n.typeArguments[1].getText().matchAll(/['"]([\w:-]+)['"]/g)) out.add(m[1]);
      for (const s of n.getSourceFile().statements) if ((ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s)) && s.name.text === name) look(s);
    }
    ts.forEachChild(n, look);
  };
  look(node);
  return [...out];
}

// What a component of another file or package takes, from the component itself: a function's first parameter, or the
// $props of what a Vue one makes.
function propsOfComponent(q, type, at) {
  const { checker } = q;
  const call = type.getCallSignatures()[0], make = type.getConstructSignatures()[0];
  const first = call?.getParameters()[0];
  if (first) return propsOfType(q, checker.getTypeOfSymbolAtLocation(first, at));
  const made = make?.getReturnType(), given = made && (checker.getPropertyOfType(made, '$props') ?? checker.getPropertyOfType(made, 'props'));
  if (given) return propsOfType(q, checker.getTypeOfSymbolAtLocation(given, at));
  return call || make ? { props: new Map(), elements: [], without: [], why: null } : null;
}

function reactProps(q, name) {
  const { ts, checker, sf } = q;
  let found = null, named = null;
  const isMe = (n) => n && ts.isIdentifier(n) && norm(n.text) === norm(name);
  const visit = (node) => {
    if (!found && ((ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) && isMe(node.name))) found = node;
    if ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && norm(node.name.text) === `${norm(name)}props`) named = node;
    ts.forEachChild(node, visit);
  };
  visit(sf);
  // The function itself, through what wraps it (forwardRef, memo), and the props type each writes.
  let fn = null, type = null;
  const dig = (n) => {
    if (!n || fn) return;
    if (ts.isFunctionLike(n)) { fn = n; return; }
    if (ts.isCallExpression(n)) {
      const w = n.expression.getText();
      if (n.typeArguments?.length) type ??= /forwardRef$/.test(w) ? n.typeArguments[1] : /memo$/.test(w) ? n.typeArguments[0] : null;
      n.arguments.forEach(dig);
    } else if (ts.isAsExpression(n) || ts.isParenthesizedExpression(n)) dig(n.expression);
  };
  if (found && ts.isVariableDeclaration(found)) { if (found.type && ts.isTypeReferenceNode(found.type)) type = found.type.typeArguments?.[0] ?? null; dig(found.initializer); } else fn = found;
  const param = fn?.parameters?.[0];
  type = param?.type ?? type;
  if (type) return propsOfType(q, checker.getTypeFromTypeNode(type), type);
  // Written with no type: what it hands the rest to.
  const rest = param && (ts.isIdentifier(param.name) ? param.name.text : param.name.elements?.find((e) => e.dotDotDotToken)?.name.getText());
  if (rest && fn.body) {
    const on = [];
    const look = (n) => { if (ts.isJsxSpreadAttribute(n) && n.expression.getText() === rest) on.push(n.parent.parent.tagName); ts.forEachChild(n, look); };
    look(fn.body);
    const all = on.map((tag) => (/^[a-z]/.test(tag.getText()) ? { props: new Map(), elements: [tag.getText()], without: [], why: null } : propsOfComponent(q, checker.getTypeAtLocation(tag), tag)));
    if (all.length && all.every(Boolean)) return { props: new Map(all.flatMap((x) => [...x.props])), elements: [...new Set(all.flatMap((x) => x.elements))], without: [], why: all.find((x) => x.why)?.why ?? null };
  }
  if (!named) return null;
  const alias = ts.isTypeAliasDeclaration(named), got = propsOfType(q, checker.getTypeAtLocation(named.name), alias ? named.type : null);
  if (!alias) for (const t of (named.heritageClauses ?? []).flatMap((h) => [...h.types])) got.why ??= missingIn(q, t);
  return got;
}

// The names an outside component takes that a Vue file draws and hands the rest to, by the name it is brought in with.
function handedOn(q, tags) {
  const { ts, sf } = q, names = new Set(), elements = new Set();
  let why = null;
  for (const tag of tags) {
    let at = null;
    for (const s of sf.statements) if (ts.isImportDeclaration(s) && s.importClause) { const c = s.importClause, on = [c.name, ...(c.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements.map((e) => e.name) : [])]; at ??= on.find((n) => n?.text === tag) ?? null; }
    const got = at && propsOfComponent(q, q.checker.getTypeAtLocation(at), at);
    if (!got || got.why) why ??= `it hands what it is given to ${tag || 'a component of another package'}, whose props could not be read`;
    else { for (const n of got.props.keys()) names.add(n); for (const e of got.elements) elements.add(e); }
  }
  return { names: [...names], elements: [...elements], why };
}
function vueProps(q, handed) {
  const own = vueOwn(q);
  if (!handed.length) return own;
  const more = handedOn(q, handed), mine = own ?? { props: new Map(), elements: [], without: [], why: null };
  return { ...mine, elements: [...new Set([...mine.elements, ...more.elements])], names: more.names, why: mine.why ?? more.why };
}
function vueOwn(q) {
  const { ts, checker, sf } = q;
  let call = null, object = null;
  const visit = (n) => {
    if (ts.isCallExpression(n) && n.expression.getText() === 'defineProps') call = n;
    if (ts.isPropertyAssignment(n) && n.name.getText() === 'props') object ??= n.initializer;
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (call?.typeArguments?.[0]) return propsOfType(q, checker.getTypeFromTypeNode(call.typeArguments[0]), call.typeArguments[0]);
  const given = call?.arguments[0] ?? object;
  if (!given) return null;
  const type = checker.getTypeAtLocation(given), props = new Map();
  if (isAny(ts, type)) return null;
  // A spread of a name nobody could find leaves no trace in the type: it is looked at itself.
  if (ts.isObjectLiteralExpression(given)) for (const p of given.properties) if (ts.isSpreadAssignment(p) && isAny(ts, checker.getTypeAtLocation(p.expression))) return null;
  for (const s of checker.getPropertiesOfType(type)) if (!/^__@/.test(s.getName())) props.set(s.getName(), {});
  return { props, elements: [], without: [], why: null };
}

// A class: what the classes it stands on add, as each framework's packages declare it. Angular's says its inputs in the
// types of the package; a web component's are the fields a page may set.
function classProps(q, text) {
  const { ts, checker, sf, file } = q;
  let cls = null;
  const visit = (n) => { if (!cls && ts.isClassLike(n) && (n.heritageClauses ?? []).some((h) => h.token === ts.SyntaxKind.ExtendsKeyword)) cls = n; ts.forEachChild(n, visit); };
  visit(sf);
  if (!cls) return null;
  const angular = classKind(file, text) === 'angular', props = new Map();
  const seen = new Set();
  // Each class it stands on, and what each mixin gives back, up to the framework's own.
  const up = (node) => {
    const base = (node.heritageClauses ?? []).find((h) => h.token === ts.SyntaxKind.ExtendsKeyword)?.types[0];
    if (!base) return null;
    if (isAny(ts, checker.getTypeAtLocation(base.expression)) || isAny(ts, checker.getTypeAtLocation(base))) return `it extends ${base.expression.getText().replace(/\s+/g, ' ').slice(0, 60)}, which could not be found`;
    const parts = [checker.getTypeAtLocation(base)].flatMap((t) => (t.isIntersection() ? t.types : [t]));
    for (const t of parts) for (const d of t.symbol?.declarations ?? []) {
      if (seen.has(d) || PLATFORM.test(slashed(d.getSourceFile().fileName))) continue;
      seen.add(d);
      if (ts.isClassLike(d)) { if (angular) inputsOf(d, t); const why = up(d); if (why) return why; }
    }
    return null;
  };
  const inputsOf = (d, t) => {
    const from = d.getSourceFile();
    if (!from.isDeclarationFile) { for (const [n, e] of Object.entries(classComponentApi(from.fileName, from.text)?.props ?? {})) props.set(n, e); return; }
    const said = d.members.find((m) => m.name && /^ɵ(?:cmp|dir)$/.test(m.name.getText()))?.type?.typeArguments?.[3];
    if (!said || !ts.isTypeLiteralNode(said)) return;
    for (const m of said.members) {
      const field = m.name.text ?? m.name.getText(), alias = ts.isLiteralTypeNode(m.type) ? m.type.literal.text : /["']?alias["']?\s*:\s*["']([^"']+)["']/.exec(m.type.getText())?.[1] ?? field;
      const s = checker.getPropertyOfType(t, field), e = s ? factOf(q, [s], true) : {};
      props.set(alias, { ...e, required: /["']?required["']?\s*:\s*true/.test(m.type.getText()) });
    }
  };
  const why = up(cls);
  if (!angular) for (const s of checker.getPropertiesOfType(checker.getTypeAtLocation(cls))) {
    const ds = s.declarations ?? [], d = ds[0], name = s.getName();
    if (!d || ds.some((x) => x.getSourceFile() === sf || PLATFORM.test(slashed(x.getSourceFile().fileName))) || /^[_#]|^__@/.test(name) || s.flags & ts.SymbolFlags.Method) continue;
    if (ts.getCombinedModifierFlags(d) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected | ts.ModifierFlags.Static | ts.ModifierFlags.Readonly)) continue;
    // One an accessor only reads is not one a page sets.
    if (ts.isGetAccessor(d) && !ds.some((x) => ts.isSetAccessor(x))) continue;
    const e = factOf(q, [s], true); if (e.type === 'function') continue;
    props.set(name, { ...e, required: false });
  }
  return { props, elements: [], without: [], why };
}
