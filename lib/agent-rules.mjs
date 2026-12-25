// agent-rules.mjs - the engine's guide for an agent outside Claude Code. Claude Code reads the guide as a command and
// its hooks route each request; Cursor, Codex, Copilot and others read their own instruction file (AGENTS.md, Cursor's
// rules). So the engine writes a short section into it, once the person says yes: route each request first and follow
// what the route prints (the same recipes Claude Code follows); before UI work, ask the engine for the component's
// contract; use only the system's tokens and components; run the edit check before committing; and what an agent
// never does on its own. Cursor and Codex also run the guard as hooks (agent-hooks.mjs). The section sits between two markers, so writing it again
// replaces it and nothing else in the file changes.
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

export const START = '<!-- rms-design-system-engine:start -->';
export const END = '<!-- rms-design-system-engine:end -->';
// The instruction files agents read, in the order they are offered. AGENTS.md is read by most of them.
export const RULE_FILES = ['AGENTS.md', 'CLAUDE.md', '.cursorrules', '.github/copilot-instructions.md', '.windsurfrules'];
const CURSOR_RULES = '.cursor/rules/design-system.mdc';

// The instruction files a project has, to be read: those above, Gemini CLI's own and each of Cursor's rules.
export function instructionFiles(root) {
  const files = [...RULE_FILES, 'GEMINI.md'].filter((f) => existsSync(join(root, f)));
  try { for (const f of readdirSync(join(root, '.cursor', 'rules')).sort()) if (/\.mdc?$/.test(f)) files.push(`.cursor/rules/${f}`); } catch { /* no Cursor rules */ }
  return files;
}

// The engine's own rules, true of any design system it checks. They are the first tier an agent reads (rule-tiers.mjs):
// the team's rules are read after them and win where the two disagree, because a team knows its own system.
export const ENGINE_RULES = [
  'For any request about the design system or the UI, first run `rms-design-system-engine --route "<the whole request, in the person\'s words>"` and do what it prints: run each RUN line, say each SAY line in your reply, and follow the recipe it names (open one with `rms-design-system-engine --recipe <name>`). It is the same guide Claude Code follows.',
  'Before UI work on a component, ask for its contract: `rms-design-system-engine --query <component>` (its props, tokens, states, where it lives and what it is for). Ask the same for a token you are unsure of.',
  'Use only the design system\'s components and tokens: no colour, size, radius, shadow or font written by hand, and no look-alike of a component the system has. When nothing fits, ask the person.',
  'Before committing a UI change, run `rms-design-system-engine --edit-check` and fix everything it reports.',
  'Run the engine\'s commands where they can open Chrome and reach Figma. In a sandbox that blocks them (Codex\'s, by default), ask to run them outside it: inside it nothing is measured in a browser.',
  'Never edit the Figma snapshots by hand, and never ask for a token in the chat (a token goes in `.env`, set by the person).',
  'Only when the person asks for it, and then through the engine\'s own command: accept a difference as debt (`--baseline`, as the route prints it), change `ds-config.json`, mark a check as done, or write to Figma. Asked, do it; not asked, offer it.',
];

// steps: what lessons became in this project (lessons.mjs agentSteps): each a correction a person said yes to holding as
// a step, so an agent that has no hooks reads it before it works.
export function rulesSection(steps = []) {
  return [
    START,
    '## Design system (rms-design-system-engine)',
    '',
    'The UI in this project follows its design system, which rms-design-system-engine checks against Figma.',
    '',
    ...ENGINE_RULES.map((r) => `- ${r}`),
    ...(steps.length ? ['', 'Learned in this project, each from a correction a person said yes to:', '', ...steps.map((r) => `- ${r}`)] : []),
    END,
  ].join('\n');
}

// The instruction files this project already has (Cursor's rules folder as one more), else AGENTS.md.
export function ruleTargets(root) {
  const found = RULE_FILES.filter((f) => existsSync(join(root, f)));
  try { if (statSync(join(root, '.cursor', 'rules')).isDirectory()) found.push(CURSOR_RULES); } catch { /* no Cursor rules folder */ }
  return found.length ? found : ['AGENTS.md'];
}
// Agents other than Claude Code set up here: what makes the section worth offering after setup.
export const otherAgents = (root) => ['AGENTS.md', '.cursorrules', '.github/copilot-instructions.md', '.windsurfrules', '.cursor'].filter((f) => existsSync(join(root, f)));

// Write the section into one file: added at its end, or put in place of the one already there. steps: as rulesSection.
// → { file, done: 'added' | 'updated' | 'unchanged' }
export function writeRules(root, file, { steps = [] } = {}) {
  const path = join(root, file);
  const section = rulesSection(steps);
  const cursor = file.endsWith('.mdc');
  let text = existsSync(path) ? readFileSync(path, 'utf8') : (cursor ? '---\ndescription: The design system rules rms-design-system-engine checks\nalwaysApply: true\n---\n' : '');
  const a = text.indexOf(START), b = text.indexOf(END);
  let next, done;
  if (a >= 0 && b > a) { next = text.slice(0, a) + section + text.slice(b + END.length); done = next === text ? 'unchanged' : 'updated'; }
  else { next = `${text}${text && !text.endsWith('\n') ? '\n' : ''}${text ? '\n' : ''}${section}\n`; done = 'added'; }
  if (done !== 'unchanged') { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, next); }
  return { file, done };
}

// The instruction files that already hold the engine's section: a step a lesson became is written there at once, the
// person having said yes to it; a file that never had the section gets it only through --agent-rules --write.
export const filesWithRules = (root) => ruleTargets(root).filter((f) => { try { return readFileSync(join(root, f), 'utf8').includes(START); } catch { return false; } });
