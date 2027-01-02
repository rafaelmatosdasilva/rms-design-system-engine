// ── A stand-in for Figma that keeps what is written on it: pages, components, variables in collections, text styles ──
export function figmaWorld({ fonts = [], maxModes = Infinity } = {}) {
  let n = 0;
  const id = (p) => `${p}:${++n}`;
  const all = new Map();
  const node = (type, more = {}) => {
    const x = {
      id: id('n'), type, name: '', children: [], x: 0, y: 0, width: 100, height: 24, description: '', fills: [], strokes: [], boundVariables: {},
      componentPropertyDefinitions: {}, componentPropertyReferences: null, layoutMode: 'NONE',
      appendChild(k) { if (k.parent) k.parent.children.splice(k.parent.children.indexOf(k), 1); this.children.push(k); k.parent = this; },
      remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); all.delete(this.id); },
      resize(w, h) { this.width = w; this.height = h; }, resizeWithoutConstraints(w, h) { this.width = w; this.height = h; },
      setBoundVariable(f, v) { if (v) this.boundVariables[f] = { type: 'VARIABLE_ALIAS', id: v.id }; else delete this.boundVariables[f]; },
      addComponentProperty(name, type, def) { const k = `${name}#${++n}:0`; this.componentPropertyDefinitions[k] = { type, defaultValue: def }; return k; },
      editComponentProperty(k, v) { if (v.defaultValue !== undefined) this.componentPropertyDefinitions[k].defaultValue = v.defaultValue; },
      deleteComponentProperty(k) { delete this.componentPropertyDefinitions[k]; },
      async setTextStyleIdAsync(s) { this.textStyleId = s; },
      async loadAsync() {},
      ...more,
    };
    all.set(x.id, x);
    return x;
  };
  const root = { children: [] };
  const cols = [], vars = [], styles = [], effects = [];
  // A style is no node: Figma gives one by its own call, never by getNodeByIdAsync.
  const style = (list, more) => { const s = { id: id('S'), name: '', boundVariables: {}, description: '', ...more, setBoundVariable(f, v) { if (v) this.boundVariables[f] = { type: 'VARIABLE_ALIAS', id: v.id }; else delete this.boundVariables[f]; }, remove() { list.splice(list.indexOf(this), 1); } }; list.push(s); return s; };
  const variable = (name, col, type) => {
    const v = { id: id('VariableID'), name, resolvedType: type, variableCollectionId: col.id, valuesByMode: {}, description: '', scopes: ['ALL_SCOPES'], remote: false,
      codeSyntax: {}, setVariableCodeSyntax(p, x) { this.codeSyntax[p] = x; }, removeVariableCodeSyntax(p) { delete this.codeSyntax[p]; },
      setValueForMode(m, x) { this.valuesByMode[m] = x; }, remove() { vars.splice(vars.indexOf(this), 1); col.variableIds.splice(col.variableIds.indexOf(this.id), 1); } };
    vars.push(v); col.variableIds.push(v.id);
    return v;
  };
  const figma = {
    mixed: Symbol('mixed'), root, all,
    async getNodeByIdAsync(i) { return all.get(i) ?? null; },
    async loadFontAsync() {},
    createPage() { const p = node('PAGE'); root.children.push(p); p.parent = root; p.remove = () => { root.children.splice(root.children.indexOf(p), 1); all.delete(p.id); }; return p; },
    createComponent: () => node('COMPONENT'), createFrame: () => node('FRAME'),
    createText: () => node('TEXT', { characters: '', fontName: { family: 'Inter', style: 'Regular' } }),
    combineAsVariants(comps, page) { const s = node('COMPONENT_SET'); for (const c of comps) s.appendChild(c); page.appendChild(s); return s; },
    createTextStyle: () => style(styles, { fontName: { family: 'Inter', style: 'Regular' }, fontSize: 12, lineHeight: { unit: 'AUTO' }, letterSpacing: { unit: 'PIXELS', value: 0 }, paragraphSpacing: 0, textCase: 'ORIGINAL' }),
    createEffectStyle: () => style(effects, { effects: [] }),
    async getStyleByIdAsync(i) { return [...styles, ...effects].find((s) => s.id === i) ?? null; },
    async listAvailableFontsAsync() { return fonts.map(([family, name]) => ({ fontName: { family, style: name } })); },
    async getLocalTextStylesAsync() { return [...styles]; },
    async getLocalEffectStylesAsync() { return [...effects]; },
    variables: {
      async getLocalVariableCollectionsAsync() { return [...cols]; },
      async getLocalVariablesAsync() { return [...vars]; },
      async getVariableByIdAsync(i) { return vars.find((v) => v.id === i) ?? null; },
      async getVariableCollectionByIdAsync(i) { return cols.find((c) => c.id === i) ?? null; },
      createVariableCollection(name) {
        const c = { id: id('VariableCollectionId'), name, modes: [{ modeId: id('m'), name: 'Mode 1' }], variableIds: [],
          renameMode(m, to) { this.modes.find((x) => x.modeId === m).name = to; }, addMode(to) { if (this.modes.length >= maxModes) throw new Error(`Limited to ${maxModes} modes only`); const m = id('m'); this.modes.push({ modeId: m, name: to }); return m; } };
        cols.push(c);
        return c;
      },
      createVariable: variable,
      createVariableAlias: (v) => ({ type: 'VARIABLE_ALIAS', id: v.id }),
      setBoundVariableForEffect: (e, _f, v) => ({ ...e, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: v.id } } }),
      setBoundVariableForPaint: (p, _f, v) => ({ ...p, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: v.id } } }),
    },
  };
  return figma;
}
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
export const run = (script, figma) => new AsyncFunction('figma', script)(figma);
