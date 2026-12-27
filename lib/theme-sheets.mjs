// theme-sheets.mjs - where each theme's values stand in the code, so a theme changed on the Themes page is handed back as a
// patch of the very file that holds it, for a person to apply (the engine never changes that file itself).
//
//   sheetIndex(css, modes)            → { mode: { sel, at: { '--x': line }, end } }   lines from 0; sel opens a new block
//   themeSheets(ROOT, cfg, brands)    → { key: [{ path, text, modes }] }              '' the system's own theme
//   themePatch(files, changes)        → { patch, count, left }                        changes: { mode: { '--x': value } }
//
// themePatch is put into the page as it is written here (THEME_PATCH_SOURCE), so the two never say different things.
import { readFileSync } from 'node:fs';
import { resolve, relative, isAbsolute } from 'node:path';
import { blockInMode } from './figma-brands.mjs';

const MAX = 400000;   // a stylesheet larger than this is left off the page: its changes are handed back as CSS alone
const blank = (s) => s.replace(/[^\n]/g, ' ');

// The selector that opens a block of a mode, as ds-config.json names the mode.
const openerOf = (mode) => {
  const sel = String(mode?.cssSelector ?? 'root'), at = /^data:([\w-]+)=(.+)$/.exec(sel), cls = /^class:([\w-]+)$/.exec(sel);
  if (at) return `[${at[1].startsWith('data-') ? at[1] : `data-${at[1]}`}="${at[2]}"]`;
  return cls ? `.${cls[1]}` : sel === 'root' ? ':root' : null;
};

export function sheetIndex(css, modes = []) {
  const text = String(css ?? '').replace(/\/\*[\s\S]*?\*\//g, blank), out = {};
  const lineAt = (i) => { let n = 0; for (let k = text.indexOf('\n'); k >= 0 && k < i; k = text.indexOf('\n', k + 1)) n++; return n; };
  const list = modes.length ? modes : [{ name: 'Light' }];
  for (const m of list) out[m.name] = { sel: openerOf(m), at: {}, end: null };
  const stack = [];
  for (let i = 0, from = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ';' ) { from = i + 1; continue; }
    if (ch === '}') { stack.pop(); from = i + 1; continue; }
    if (ch !== '{') continue;
    const sel = text.slice(from, i).trim(); from = i + 1;
    if (sel.startsWith('@')) { stack.push(sel); continue; }
    const close = text.indexOf('}', i), end = close < 0 ? text.length : close;
    const block = { media: stack.filter((x) => /^@media\b/i.test(x)).map((x) => x.replace(/^@media\s*/i, '')).join(' and ') || null, sel };
    const hit = list.filter((m) => (m.cssSelector ?? 'root') !== 'root' && blockInMode(block, m));
    for (const m of hit.length ? hit : list.filter((x) => (x.cssSelector ?? 'root') === 'root' && blockInMode(block, x))) {
      const o = out[m.name];
      for (const d of text.slice(i + 1, end).matchAll(/(--[\w-]+)\s*:[^;}\n]+(?=[;\n]|$)/g)) o.at[d[1]] = lineAt(i + 1 + d.index);
      // A block closed on a line of its own takes a new declaration above it. One written on a single line does not.
      const l = lineAt(end); if (close >= 0 && /^\s*$/.test(text.slice(text.lastIndexOf('\n', end - 1) + 1, end))) o.end = l;
    }
    i = end; from = end + 1;
  }
  return out;
}

export function themeSheets(ROOT, cfg = {}, brands = []) {
  const modes = [...(cfg.figma?.modes ?? []), ...(cfg.figma?.collections ?? []).flatMap((c) => c.modes ?? [])], out = {};
  const read = (f) => {
    if (typeof f !== 'string' || /^https?:\/\//.test(f) || !/\.css$/i.test(f)) return null;
    const path = relative(resolve(ROOT), resolve(ROOT, f)).split('\\').join('/'); if (isAbsolute(path) || path.startsWith('..')) return null;
    try { const text = readFileSync(resolve(ROOT, f), 'utf8'); return text.length > MAX ? null : { path, text, modes: sheetIndex(text, modes) }; } catch { return null; }
  };
  const own = [].concat(cfg.paths?.themeCSS ?? []).map(read).filter(Boolean); if (own.length) out[''] = own;
  const stem = (f) => String(f).split('/').pop().replace(/\.css$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  for (const f of [].concat(cfg.brands?.css ?? [])) {
    const b = brands.find((x) => String(x.key).toLowerCase() === stem(f)) ?? brands.find((x) => stem(x.name) === stem(f)), r = b && read(f);
    if (r) (out[b.key] ??= []).push(r);
  }
  return out;
}

// A unified diff of the files, each changed value on its own line, one not there yet above the end of its mode's block, or
// in a block of its own at the file's end. left: what no file could take.
export function themePatch(files, changes) {
  var out = [], count = 0, left = [], ops = files.map(function (f) { return { f: f, set: {}, add: {}, tail: {} }; });
  Object.keys(changes).forEach(function (m) {
    Object.keys(changes[m]).forEach(function (n) {
      var has = function (o) { return o.f.modes[m] && o.f.modes[m].at[n] != null; };
      var o = ops.filter(has)[0] || ops.filter(function (x) { return Object.keys(x.f.modes).some(function (k) { return x.f.modes[k].at[n] != null; }); })[0] || ops[ops.length - 1], b = o && o.f.modes[m];
      if (!b || !(has(o) || b.end != null || b.sel)) { left.push(n); return; }
      count++;
      if (has(o)) (o.set[b.at[n]] = o.set[b.at[n]] || []).push([n, changes[m][n]]);
      else if (b.end != null) (o.add[b.end] = o.add[b.end] || []).push('  ' + n + ': ' + changes[m][n] + ';');
      else (o.tail[b.sel] = o.tail[b.sel] || []).push('  ' + n + ': ' + changes[m][n] + ';');
    });
  });
  ops.forEach(function (o) {
    var nl = /\n$/.test(o.f.text), was = o.f.text.split('\n'); if (nl) was.pop();
    // Every line as it was (' '), taken out ('-') or put in ('+').
    var rows = [];
    was.forEach(function (l, i) {
      (o.add[i] || []).forEach(function (x) { rows.push(['+', x]); });
      if (!o.set[i]) { rows.push([' ', l]); return; }
      var now = l; o.set[i].forEach(function (x) { var at = now.lastIndexOf(x[0] + ':'); if (at < 0) at = now.search(new RegExp(x[0] + '\\s*:')); var from = now.indexOf(':', at) + 1, end = now.slice(from).search(/[;}]/); now = now.slice(0, from) + ' ' + x[1] + (end < 0 ? '' : now.slice(from + end)); });
      if (now === l) rows.push([' ', l]); else rows.push(['-', l], ['+', now]);
    });
    Object.keys(o.tail).forEach(function (sel) { rows.push(['+', sel + ' {']); o.tail[sel].forEach(function (x) { rows.push(['+', x]); }); rows.push(['+', '}']); });
    var touched = rows.map(function (r, i) { return r[0] === ' ' ? -1 : i; }).filter(function (i) { return i >= 0; }); if (!touched.length) return;
    var lines = ['--- a/' + o.f.path, '+++ b/' + o.f.path], a = 0, b = 0, at = rows.map(function (r) { var p = [a, b]; if (r[0] !== '+') a++; if (r[0] !== '-') b++; return p; });
    var last = was.length;   // the old file's last line, said when the file does not end in a new one
    for (var i = 0; i < touched.length;) {
      var from = Math.max(0, touched[i] - 3), j = i; while (j + 1 < touched.length && touched[j + 1] - touched[j] <= 6) j++;
      var to = Math.min(rows.length, touched[j] + 4), part = rows.slice(from, to), olds = part.filter(function (r) { return r[0] !== '+'; }).length, news = part.filter(function (r) { return r[0] !== '-'; }).length;
      lines.push('@@ -' + (olds ? at[from][0] + 1 : at[from][0]) + ',' + olds + ' +' + (news ? at[from][1] + 1 : at[from][1]) + ',' + news + ' @@');
      part.forEach(function (r, k) { lines.push(r[0] + r[1]); if (!nl && r[0] !== '+' && at[from + k][0] === last - 1) lines.push('\\ No newline at end of file'); });
      i = j + 1;
    }
    out.push(lines.join('\n') + '\n');
  });
  return { patch: out.join(''), count: count, left: left };
}
export const THEME_PATCH_SOURCE = themePatch.toString();
