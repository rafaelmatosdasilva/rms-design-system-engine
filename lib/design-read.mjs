// design-read.mjs - what came back when the agent read the design in Figma, and an edit written from a picture of it.
//
// A design read through the Figma MCP can fail quietly: the answer is cut because the frame is too large, Figma sends an
// outline in place of the data, or the agent only asked for a screenshot. It then writes the code from a picture, with
// sizes, colours and components it can only guess, and the reply reads as if the design had been followed. The session's
// own record of tool calls says what arrived. So an edit to the interface made while the design's data never arrived is
// held once, with the call that reads it; where it could not be read, the edit passes and the reply has to say so.
//
//   designRead(tool, input, result, { error }) → what one call brought back, or null when it is no design read:
//     { node, file, got: 'data' | 'outline' | 'cut' | 'failed' | 'picture', saved?, ids?, names?, examples? }
//   designEvents(entries)          the session in order, from a transcript (Claude Code): reads, files opened, messages
//   unread(events)                 the last design asked for whose data never arrived, or null
//   unexampled(read, maps, named)  the components in the frame with a Code Connect file whose example did not come back
//   designReadVerdict(event, { root, cfg, entries, designs, reads }) → { decision: 'deny', reason } | null
//   designReadOwed(root, { session, reply, reads }) → the lines the reply still owes, each asked for once
//   noteDesign(list, read)         the same record for Cursor and Codex, which give no transcript: their hooks run
//                                  after each call to the Figma MCP (agent-hooks.mjs) and keep what it answered
//
// Precise before complete: a session with no design read, a design whose data arrived (whole, or frame by frame), a
// file that draws nothing, and an agent whose hooks do not show the answer are never held.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, basename } from 'node:path';
import { OUT_DIR } from './names.mjs';
import { normalizeNodeId } from './codeconnect-check.mjs';
import { codeConnectMaps } from './code-connect-map.mjs';
import { figmaLink } from './figma-link.mjs';
import { sessionReads, governedBy } from './read-first.mjs';
import { isTestFile } from './test-files.mjs';
import { slashed } from './shown-path.mjs';
import { noteFired } from './check-fires.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// The tools that answer with a design, by the end of their name: the server's own name is whatever the project gave it.
const DATA_TOOL = /^(get_design_context|get_figma_data|figma_get_component_for_development\w*|figma_get_file_data)$/;
const PICTURE_TOOL = /^(get_screenshot|figma_(take|capture)_screenshot|figma_get_component_image)$/;
const SCRIPT_TOOL = /^(use_figma|figma_execute)$/;
// The same, as the matcher a hook is installed with.
export const DESIGN_TOOLS = 'mcp__.*(get_design_context|get_metadata|get_screenshot|get_figma_data|figma_get_\\w+|figma_(take|capture)_screenshot)';

// The text and the pictures of an answer, whatever wraps it: a string, MCP content blocks, or JSON of either.
function partsOf(r, out = { text: '', pictures: 0, error: false }, deep = 0) {
  if (r == null || deep > 6) return out;
  if (typeof r === 'string') {
    if (/^\s*[[{]/.test(r)) { try { const o = JSON.parse(r); if (o && typeof o === 'object' && (Array.isArray(o) ? o.some((x) => x?.type) : o.content || o.type || o.result)) return partsOf(o, out, deep + 1); } catch { /* text that starts like JSON */ } }
    out.text += `${r}\n`;
  } else if (Array.isArray(r)) for (const x of r) partsOf(x, out, deep + 1);
  else if (typeof r === 'object') {
    if (r.isError === true || r.is_error === true) out.error = true;
    if (r.type === 'image' || (typeof r.mimeType === 'string' && r.mimeType.startsWith('image/'))) out.pictures++;
    else if (typeof r.text === 'string') partsOf(r.text, out, deep + 1);
    else if (r.content != null) partsOf(r.content, out, deep + 1);
    else if (r.result != null) partsOf(r.result, out, deep + 1);
    else out.text += `${JSON.stringify(r)}\n`;
  }
  return out;
}

const SNIPPET = /<CodeConnectSnippet\b[\s\S]*?(?:<\/CodeConnectSnippet>|$)/g;
export function designRead(tool, input = {}, result = null, { error = false } = {}) {
  const t = String(tool ?? '').split('__').pop();
  const wants = DATA_TOOL.test(t) ? 'data' : PICTURE_TOOL.test(t) ? 'picture' : t === 'get_metadata' ? 'outline' : SCRIPT_TOOL.test(t) ? 'script' : null;
  if (!wants || result == null) return null;
  const p = partsOf(result), failed = error || p.error;
  const node = normalizeNodeId(input.nodeId ?? input.node_id ?? [input.nodeIds ?? input.node_ids ?? []].flat()[0] ?? null);
  const base = { node, file: input.fileKey ?? input.file_key ?? null };
  const ids = () => [...new Set([...p.text.matchAll(/\bid="(\d+:\d+)"/g)].map((m) => m[1]))].slice(0, 400);
  // A script's answer is what the agent asked Figma for, so it knows what it reads. An outline asked for is a way to
  // find a frame, never a design read by itself: only what it holds is kept.
  if (wants === 'script') return failed ? null : { ...base, got: 'data' };
  if (wants === 'outline') return failed || !ids().length ? null : { ...base, got: 'map', ids: ids() };
  const cut = /saved to:?\s*([^\s"'`]+)/i.exec(p.text);
  if (/Output too large|exceeds maximum allowed tokens/i.test(p.text)) return { ...base, got: 'cut', ...(cut ? { saved: cut[1].replace(/[.,)]+$/, '') } : {}) };
  if (wants === 'picture') return failed ? null : { ...base, got: 'picture' };
  if (failed) return { ...base, got: 'failed' };
  if (/sparse metadata response|MUST call get_design_context on/i.test(p.text)) return { ...base, got: 'outline', ids: ids() };
  if (!/[<{]/.test(p.text)) return { ...base, got: p.pictures ? 'picture' : 'failed' };
  const snippets = p.text.match(SNIPPET) ?? [];
  const names = (s) => [...new Set([...s.matchAll(/\bdata-name="([^"]+)"/g)].map((m) => norm(m[1])).filter(Boolean))].slice(0, 200);
  return { ...base, got: 'data', names: names(p.text.replace(SNIPPET, '')), examples: [...new Set(snippets.flatMap((s) => [...names(s), ...[...s.matchAll(/<([A-Za-z][\w.-]*)/g)].map((m) => norm(m[1]))]))].filter((x) => x !== 'codeconnectsnippet').slice(0, 200) };
}

// ── The session in order ──────────────────────────────────────────────────────────────────────────────────────────
// Each: { turn: true } a message of the person's · { opened: path or command } · a design read.
// What a hook, Claude Code or an interruption wrote into the transcript as if the person had.
const NOT_THE_PERSON = /^(<system-reminder>|\[Request interrupted|(Stop|SubagentStop) hook feedback|(PreToolUse|PostToolUse|UserPromptSubmit|Stop|SessionStart)(:\S*)? (hook|says)\b)/i;
export function designEvents(entries = []) {
  const out = [], calls = new Map();
  for (const e of entries) {
    const c = e?.message?.content;
    if (e?.type === 'assistant' && Array.isArray(c)) for (const b of c) {
      if (b?.type !== 'tool_use') continue;
      if (b.name === 'Read') out.push({ opened: String(b.input?.file_path ?? '') });
      else if (b.name === 'Bash') out.push({ opened: String(b.input?.command ?? '') });
      else if (/^mcp__/.test(String(b.name))) calls.set(b.id, b);
    }
    if (e?.type !== 'user') continue;
    const words = (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b?.type === 'text').map((b) => b.text).join('\n') : '').trim();
    if (words && !e.isMeta && !NOT_THE_PERSON.test(words)) out.push({ turn: true });
    if (Array.isArray(c)) for (const b of c) {
      const call = b?.type === 'tool_result' ? calls.get(b.tool_use_id) : null;
      const r = call ? designRead(call.name, call.input ?? {}, b.content ?? '', { error: b.is_error === true }) : null;
      if (r) out.push(r);
    }
  }
  return out;
}
// What Cursor's and Codex's hooks keep, the newest last.
export const noteDesign = (list, x) => [...(Array.isArray(list) ? list : []), x].slice(-120);

// An answer that was cut is read once the file it was saved to is opened. Figma read through its own command line
// counts as its data: what it printed is not ours to judge.
function settled(events) {
  const cuts = [];
  return events.map((e) => {
    if (e.got === 'cut' && e.saved) cuts.push(e);
    if (!e.opened) return e;
    const c = cuts.find((x) => e.opened.includes(basename(x.saved)));
    return c ? { node: c.node, file: c.file, got: 'data' } : /(^|[\s;&|(/])figma-cli\s/.test(e.opened) ? { node: null, file: null, got: 'data' } : e;
  });
}
const ASKED = /^(picture|cut|outline|failed)$/;
export function unread(events = []) {
  const all = settled(events);
  let at = -1; for (let i = all.length - 1; i >= 0; i--) if (ASKED.test(all[i].got)) { at = i; break; }
  if (at < 0) return null;
  const last = all[at], same = (e) => e.node === last.node && (!e.file || !last.file || e.file === last.file);
  let from = 0; for (let i = at; i >= 0; i--) if (all[i].turn) { from = i; break; }
  const data = all.map((e, i) => ({ e, i })).filter((x) => x.e.got === 'data');
  // Its own data, whenever it came; any data since the message it was asked in (its frames, read one by one); or the
  // data of a frame an outline says is inside it.
  const inside = new Set(all.filter((e) => e.ids && same(e)).flatMap((e) => e.ids));
  if (data.some(({ e, i }) => i > from || (last.node && same(e)) || (e.node && inside.has(e.node)))) return null;
  // Why, when a picture was taken after the read that failed.
  const tried = all.filter((e) => same(e) && /^(cut|outline|failed)$/.test(e.got)).pop() ?? null;
  return { node: last.node, file: last.file, picture: all.some((e) => e.got === 'picture' && same(e)), why: tried?.got ?? 'never', saved: tried?.saved ?? null };
}

// ── A component whose Code Connect example did not come back ──────────────────────────────────────────────────────
// named: { <node id>: the contract's name } so a file is found by the component it maps, whatever it calls it.
export function unexampled(read, maps = [], named = {}) {
  const shown = new Set(read?.names ?? []), came = new Set(read?.examples ?? []), out = [];
  for (const m of maps) {
    const label = named[m.nodeId] ?? m.id ?? m.tag;
    const keys = [...new Set([named[m.nodeId], m.id, m.tag].map(norm).filter(Boolean))];
    if (!label || !keys.some((k) => shown.has(k)) || keys.some((k) => came.has(k)) || out.some((x) => x.name === label)) continue;
    out.push({ kind: 'example-missing', name: label, file: m.file });
  }
  return noteFired('design-read.mjs', out);
}

// ── The record of what was held and what was written ──────────────────────────────────────────────────────────────
const recordFile = (root) => join(root, OUT_DIR, 'design-reads.json');
function readRecord(root, session) {
  let r = null; try { r = JSON.parse(readFileSync(recordFile(root), 'utf8')); } catch { /* none yet */ }
  return r && (r.session ?? null) === (session ?? null) ? r : { session: session ?? null, held: {}, wrote: {}, looked: {}, examples: {} };
}
function writeRecord(root, r) { try { mkdirSync(join(root, OUT_DIR), { recursive: true }); writeFileSync(recordFile(root), JSON.stringify(r, null, 2) + '\n'); } catch { /* a help, never a blocker */ } }

// A file that draws the interface, in every framework alike: a template, a page, a style sheet, or a script whose edit
// writes markup or a style. Never a test, a build or the engine's own.
const DRAWS = /\.(html?|vue|jsx|tsx|css|scss|sass|less)$/i, MAY_DRAW = /\.[cm]?[jt]s$/i;
const SKIP = /(^|\/)(node_modules|dist|build|contracts|\.design-system-engine-out|\.design-system-engine-refs)\//;
function draws(event, root) {
  const i = event?.tool_input ?? {}, at = String(i.file_path ?? i.path ?? ''), file = slashed(isAbsolute(at) ? relative(root, at) : at);
  if (!file || SKIP.test(file) || isTestFile(at, { root })) return null;
  if (DRAWS.test(file)) return file;
  const text = [i.content, i.new_string, ...(i.edits ?? []).map((e) => e?.new_string)].filter(Boolean).join('\n');
  return MAY_DRAW.test(file) && /(html|css)`|<\/?[A-Za-z][\w-]*[\s>/]|\btemplate\s*:/.test(text) ? file : null;
}

// { <node id>: name } of the project's contracts.
function contractNodes(root, cfg) {
  const dir = resolve(root, cfg.contracts?.out ?? 'contracts'), out = {};
  let files; try { files = readdirSync(dir).filter((f) => f.endsWith('.contract.json')); } catch { return out; }
  for (const f of files) { try { const id = normalizeNodeId(JSON.parse(readFileSync(join(dir, f), 'utf8')).figmaNodeId); if (id) out[id] = f.slice(0, -'.contract.json'.length); } catch { /* unreadable: not named */ } }
  return out;
}

const WHY = {
  never: 'its data was never asked for',
  cut: 'its data was too large and arrived cut',
  outline: 'Figma sent an outline of it, not its data',
  failed: 'Figma did not answer with its data',
};
const nodeSaid = (u) => (u.node ? `node ${u.node}` : 'the frame selected in Figma');
// The call that reads it, by what went wrong.
function howToRead(u) {
  const link = figmaLink(u.file, u.node), call = `get_design_context${u.node ? ` with nodeId "${u.node}"` : ''}${u.file ? ` and fileKey "${u.file}"` : ''}`;
  const smaller = link ? `run rms-design-system-engine --screen-ready "${link}", which lists the smaller frames, and call get_design_context on each` : 'call get_design_context on each frame inside it, one at a time';
  if (u.why === 'cut') return `${u.saved ? `open ${u.saved} in parts, or ` : ''}${smaller}`;
  if (u.why === 'outline') return smaller;
  if (u.why === 'failed') return `call ${call} again (the link may name a layer that is gone, or a file this account cannot open)`;
  return `call ${call}`;
}

export function designReadVerdict(event, { root = process.cwd(), cfg = {}, entries = [], designs = null, reads = null } = {}) {
  if (cfg.hooks === false) return null;
  const file = draws(event, root);
  if (!file) return null;
  const events = entries.length ? designEvents(entries) : Array.isArray(designs) ? designs : [];
  if (!events.some((e) => e.got)) return null;
  const session = event?.session_id ?? null, rec = readRecord(root, session), was = JSON.stringify(rec);
  const u = unread(events), key = (x) => x.node ?? 'selection';
  // A component the engine already told the agent about, from Figma's own facts: its picture is beside its data.
  let nodes = null; const named = () => (nodes ??= contractNodes(root, cfg));
  const name = u?.node ? named()[u.node] ?? null : null, turn = events.filter((e) => e.turn).length;
  const known = name && governedBy(name, sessionReads(entries, reads ?? []));
  // Written from a picture, then read after all: nothing is owed any more.
  // Its own data, or any that came in the same message of the person's (its frames, read one by one).
  for (const [k, w] of Object.entries(rec.wrote)) if ((!u && w.turn === turn) || (key(u ?? {}) !== k && settled(events).some((e) => e.got === 'data' && key(e) === k))) delete rec.wrote[k];
  // The examples that did not come, looked for once a frame.
  let maps = null;
  for (const e of events) {
    if (e.got !== 'data' || !e.names?.length || rec.looked[key(e)]) continue;
    maps ??= codeConnectMaps(root);
    rec.looked[key(e)] = true;
    for (const x of maps.length ? unexampled(e, maps, named()) : []) rec.examples[x.name] ??= x.file;
  }
  let verdict = null;
  if (u && !known) {
    // One patch of several files is one edit: each of its files is held with it.
    const call = event?.tool_use_id ?? null, before = rec.held[key(u)];
    if (!before || (call && before.call === call)) {
      rec.held[key(u)] = { at: new Date().toISOString(), call };
      const ex = Object.entries(rec.examples).map(([n, f]) => `${n} (${f})`);
      verdict = { decision: 'deny', reason: `This edit writes ${basename(file)} from ${u.picture ? 'a picture of ' : ''}a design whose data never arrived (${nodeSaid(u)}): ${WHY[u.why]}. ${u.picture ? 'A picture has' : 'Without it there are'} no values, names or components to copy, so each would be a guess. Read the design first: ${howToRead(u)}.${name ? ` It is ${name}: rms-design-system-engine --query ${name} gives what the engine holds of it.` : ''}${ex.length ? ` Open the Code Connect file of each component whose example did not come back too: ${ex.join(', ')}.` : ''} Then make the same edit again from what it says. If it cannot be read, make the edit again and say in your reply that it was written ${u.picture ? 'from a picture' : 'without the design\'s data'}.` };
    } else rec.wrote[key(u)] ??= { file: basename(file), picture: u.picture, why: u.why, said: nodeSaid(u), turn };
  }
  if (!verdict && Object.keys(rec.examples).length) rec.drew = true;
  if (JSON.stringify(rec) !== was) writeRecord(root, rec);
  return verdict;
}

// What the reply owes the person, asked for once: that the code was written without the design's data, and each component
// whose Code Connect example never came and whose file nobody opened.
const SAYS_PICTURE = /\b(from|using|based on|a partir d\w*|com base n\w*)\b[^.\n]{0,60}\b(picture|image|screenshot|imagem|captura)|\b(not|never|without|couldn['’]?t|n[ãa]o|sem)\b[^.\n]{0,60}\b(data|dados)\b/i;
export function designReadOwed(root, { session = null, reply = '', reads = [] } = {}) {
  const rec = readRecord(root, session), out = [], text = String(reply);
  for (const w of Object.values(rec.wrote ?? {})) {
    if (w.told) continue;
    w.told = true;
    if (!SAYS_PICTURE.test(text)) out.push({ check: 'picture', text: `- ${w.file} was written ${w.picture ? 'from a picture of the design' : 'without the design\'s data'} (${w.said}): ${WHY[w.why]}. Its values, names and components were not read from Figma, so check them there.` });
  }
  if (rec.drew && !rec.toldExamples) {
    const open = Object.entries(rec.examples).filter(([, f]) => !reads.some((r) => String(r.text ?? '').includes(basename(f))));
    if (open.length) rec.toldExamples = true;
    for (const [n, f] of open) if (!(text.toLowerCase().includes(n.toLowerCase()) && /code connect/i.test(text))) out.push({ check: 'example', text: `- ${n} has a Code Connect file (${f}) and Figma did not send its example, so what was written was not compared with it.` });
  }
  if (Object.keys(rec.wrote ?? {}).length || rec.toldExamples) writeRecord(root, rec);
  return out;
}
