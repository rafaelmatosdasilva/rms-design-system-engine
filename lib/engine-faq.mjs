// engine-faq.mjs - the questions teams ask most about the engine itself, answered once, in plain words.
//
// People ask the same things again and again: which side is right when Figma and the code disagree, whether the engine
// changes their code, whether anything leaves their computer. The answers are all in the docs, spread over several pages.
// This list says each one in a sentence or two and points at the section that says it in full, so an agent reading the
// published llms.txt answers from the engine's own words instead of guessing (control-center-machine.mjs writes it there).
//
// Each answer leads with the answer itself (yes, no, or what happens), then at most three short points. No request to
// type goes here: the features page is the one list of those. A part's stage is never said here either, since only the
// features page holds it. test/engine-faq.test.mjs keeps every link on a heading that exists.
//
//   DOCS_BASE        → where the docs are published, the links' base
//   ENGINE_FAQ       → [{ q, also, a, more?, doc }]: the question, other ways people ask it, the answer, its points, its docs section
//   faqLines(base)   → the list as llms.txt lines, each answer linking its docs section

export const DOCS_BASE = 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/docs/';

export const ENGINE_FAQ = [
  {
    q: 'Which side is right when Figma and the code disagree?',
    also: ['if figma and code disagree which one wins', 'figma says one value code says another who is right', 'does the engine suggest a direction or just flag it', 'who is right figma or the code', 'what is the source of truth figma or code', 'how does it decide which side to fix'],
    a: 'It suggests a direction. Every difference goes to the side that should change.',
    more: ['If your team has said which side is right, that decides, whatever moved: Figma, the code, the docs, or a split where Figma owns names and structure and the code owns values and behaviour.', 'Until your team chooses, Figma leads, unless the engine’s record shows the code changed since the two last agreed. Every report says this was assumed.', 'A difference it can’t place is marked not sorted, with the question that would settle it. It never guesses.'],
    doc: 'audit.md#which-one-is-right',
  },
  {
    q: 'Does the engine change my code?',
    also: ['does it rewrite my components automatically', 'will it edit my code', 'does it write to my project', 'can it modify my files'],
    a: 'No. It never changes code people wrote. What it finds comes back as a patch for a person to apply.',
    more: ['It may write to Figma, generated code, its own files and your issue tracker, only where your project’s settings allow it.', 'In Claude Code it asks before a commit, a push or a setting change.'],
    doc: 'security.md#what-it-may-change',
  },
  {
    q: 'Does it change Figma?',
    also: ['does it write back to figma or is it read only', 'will it ever edit my figma file without asking', 'will it edit my figma file', 'does it write to figma'],
    a: 'Only if you say yes. It reads Figma, and every change it makes there can be taken back.',
    doc: 'features.md#what-you-can-count-on',
  },
  {
    q: 'Can I keep a difference on purpose?',
    also: ['mark a mismatch as intentional', 'how do i accept a difference', 'a difference is intentional', 'ignore a difference between figma and code'],
    a: 'Yes. Tell Claude to keep it and say why. From then on it never fails a check.',
    more: ['It is saved with the reason, who decided and when.', 'If Figma or the code later changes that value, the difference opens again.', 'Only a person can keep one. The AI asks you and never writes the reason for you.'],
    doc: 'audit.md#differences-you-keep-on-purpose',
  },
  {
    q: 'What is the difference between debt and a kept difference?',
    also: ['accept a difference as known debt', 'fix a difference later'],
    a: 'Debt is a difference you will fix later. A kept difference is one you decided to keep.',
    more: ['Accept one as debt and everything else is still checked.'],
    doc: 'audit.md#differences-you-keep-on-purpose',
  },
  {
    q: 'Is anything sent anywhere?',
    also: ['is any of my data sent anywhere', 'os meus dados saem da minha maquina', 'is my figma file stored on your servers', 'is anything sent to an external server', 'does my data leave my computer', 'is it safe for our code', 'does the engine have telemetry', 'where does it run'],
    a: 'No. The engine runs on your computer or your CI runner, with no server, no account and no telemetry.',
    more: ['It talks only to the tools you use (Figma, your code host, Notion), with your own sign-ins. Your tokens stay in your own .env file.', 'In Claude Code, what the AI reads goes to Anthropic under your own Claude account.'],
    doc: 'security.md#at-a-glance',
  },
  {
    q: 'How do I set up the engine?',
    also: ['how do i install it and get it running', 'set this up for my own design system', 'how do i install it', 'what does the engine need', 'set up a new project'],
    a: 'Install needs Git and Node.js 22 or newer. Then ask Claude Code to set up your project.',
    more: ['It asks where your code and Figma are, and writes your ds-config.json.'],
    doc: 'setup.md#set-up-a-project',
  },
  {
    q: 'How do I check a component against Figma?',
    also: ['compare a component with figma', 'does the code match figma', 'run the parity check'],
    a: 'Ask Claude Code to check it, by its name.',
    more: ['It draws the component in a real browser and compares colours, sizes, spacing, states and options with Figma, in every mode.', 'Each difference is listed with who fixes it: the designer in Figma or a developer in the code.'],
    doc: 'features.md#measure-figma-code-parity',
  },
  {
    q: 'How does the engine handle dark mode?',
    also: ['are modes checked', 'does it check light and dark', 'does it check every theme'],
    a: 'Yes. Every check runs in each mode, light and dark included.',
    more: ['When two sets of modes switch together (Light and Dark, Desktop and Phone), every combination is opened in the browser too.', 'A problem that appears only in one combination is listed with that combination.'],
    doc: 'audit.md#mode-combinations',
  },
  {
    q: 'How do I check accessibility?',
    also: ['como rodo a verificacao de acessibilidade', 'run axe checks on every component', 'how do i test accessibility', 'run an accessibility check'],
    a: 'Ask Claude Code to check a component’s accessibility, by its name. It is tested against WCAG 2.2 A and AA.',
    more: ['It is tried in a real browser, in every state and colour mode, and each failure says who fixes it.'],
    doc: 'features.md#test-accessibility',
  },
  {
    q: 'How is accessibility tested?',
    also: ['does it check accessibility', 'which wcag level', 'is the system accessible'],
    a: 'Against WCAG 2.2 A and AA, with each component tried in a real browser, in every state and colour mode.',
    more: ['Contrast, keyboard focus, touch targets, zoom and reading needs. Each failure names its criterion and who fixes it.', 'Automated checks can’t prove full WCAG conformance, so what only a person can judge comes with short steps to check by hand.'],
    doc: 'features.md#test-accessibility',
  },
  {
    q: 'How do I publish the control center?',
    also: ['how to publish the docs site', 'como publico o site de documentacao', 'put the site on our own domain', 'share the control center with the team', 'host the control center'],
    a: 'Ask Claude Code to publish it. It goes to GitHub Pages or GitLab Pages on every push.',
    more: ['It also updates on its own when your docs change.'],
    doc: 'features.md#publish-a-living-control-center',
  },
  {
    q: 'How do I rebuild the control center?',
    also: ['get the site running locally', 'build the control center', 'update the control center', 'refresh this page'],
    a: 'Ask Claude Code to rebuild it. Only the parts your change reached are built again.',
    more: ['Once you have built it, your own copy also rebuilds after each commit and each pull.'],
    doc: 'features.md#publish-a-living-control-center',
  },
  {
    q: 'What should I fix first?',
    also: ['which component needs the most work', 'where do we start'],
    a: 'Ask Claude Code. It names the component with the most left to fix.',
    doc: 'features.md#measure-figma-code-parity',
  },
  {
    q: 'Can I trust the results?',
    also: ['what if a check fails to run', 'are the checks reliable'],
    a: 'Yes. A check that could not run says Not run, never Pass.',
    more: ['Every check is tested with a mistake planted on purpose.'],
    doc: 'features.md#what-you-can-count-on',
  },
  {
    q: 'Does it work with Cursor?',
    also: ['how do i connect it to cursor', 'ask it questions from my editor', 'can other ai tools use it', 'does it work outside claude code', 'can i use it through mcp'],
    a: 'Yes. Cursor, Codex and other tools with a terminal use the same commands.',
    more: ['Tools with no terminal, such as prototyping tools, reach it through MCP.'],
    doc: 'setup.md#in-other-ai-tools',
  },
  {
    q: 'How are decisions recorded?',
    also: ['how do we record a decision', 'log why we chose one pattern over another', 'where are design decisions kept', 'how do i record a decision', 'why was this decided'],
    a: 'Say the decision to Claude Code, answer it in the control center, or write it in your docs. Each one is saved as its own decision record in your docs.',
    more: ['A record is never edited: a newer decision replaces it.', 'Each decision shows on the Decisions page and on the component it is about, with its reason, who decided and when.', 'Agents read every decision before they build.'],
    doc: 'features.md#record-design-decisions',
  },
  {
    q: 'How do I connect Figma?',
    also: ['where do i put the figma link', 'point it at our figma file', 'what do i need to connect figma', 'como configuro o figma', 'figma token'],
    a: 'Give it the link when you set the project up: Claude asks where your code and Figma are.',
    more: ['It reads Figma through the Figma tool you already use (figma-cli, Figma Console MCP or Claude’s Figma tool), or the Figma API with a FIGMA_TOKEN in your own .env file.', 'It only reads Figma unless you say yes to a change.'],
    doc: 'features.md#set-up',
  },
  {
    q: 'Does it need a paid Figma seat?',
    also: ['figma api limits', 'figma quota', 'does a free figma plan work'],
    a: 'A Figma seat has a limited number of API calls a day or a month, and the engine keeps within it.',
    more: ['It skips a refresh when the file hasn’t changed, and asks each thing only once.', 'If Figma says the limit is reached, it stops, says how long to wait, and keeps what it had.'],
    doc: 'setup.md#figma-quota',
  },
  {
    q: 'How often do the checks run?',
    also: ['is it automatic or manual', 'does it run on every push', 'when does it check'],
    a: 'Whenever you ask, and on every push once your team’s CI job is set up.',
    more: ['Your own copy of the control center rebuilds after each commit and each pull.'],
    doc: 'features.md#publish-a-living-control-center',
  },
  {
    q: 'Does it block my build?',
    also: ['can it fail ci', 'does it fail a pull request', 'what happens when it finds a mismatch'],
    a: 'Only for something new: a merge or pull request that adds an accessibility blocker the last build didn’t have fails.',
    more: ['A difference you keep on purpose, or accept as known debt, never fails a check.', 'Every other difference is listed with who fixes it.'],
    doc: 'features.md#test-accessibility',
  },
  {
    q: 'How do I update the engine?',
    also: ['how do i update it when a new version comes out', 'does it update itself'],
    a: 'It updates itself: once a day it pulls the latest version.',
    more: ['Setting DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1 turns that off.'],
    doc: 'security.md#what-goes-over-the-network',
  },
  {
    q: 'Does it need internet?',
    also: ['does it work offline'],
    a: 'Only to reach the tools you use: Figma, your code host, Notion, and its daily update. The checks run on your computer.',
    doc: 'security.md#what-goes-over-the-network',
  },
  {
    q: 'How do I see all differences between Figma and code?',
    also: ['report of all differences', 'list every mismatch'],
    a: 'Ask Claude Code to check everything. Every difference goes in one list, grouped by component, with who fixes each.',
    doc: 'features.md#measure-figma-code-parity',
  },
  {
    q: 'Is the accessibility testing a replacement for manual testing?',
    also: ['do we still need manual accessibility testing', 'screen reader testing'],
    a: 'No. Automated checks find many failures, but they can’t prove a product meets WCAG.',
    more: ['For what only a person can judge, it gives short steps to check by hand, and records who checked and when.', 'When you ask, it also listens with VoiceOver or NVDA.'],
    doc: 'features.md#test-accessibility',
  },
  {
    q: 'What happens to a kept difference when the design changes?',
    also: ['what happens to a difference i marked as intentional when it changes'],
    a: 'It opens again. Only that exact difference is kept, so a new value in Figma or the code is checked again.',
    doc: 'audit.md#differences-you-keep-on-purpose',
  }
];

export function faqLines(base = DOCS_BASE) {
  return ENGINE_FAQ.flatMap((f) => [`- **${f.q}** ${f.a} [Read more](${base}${f.doc})`, ...(f.more ?? []).map((m) => `    - ${m}`)]);
}
