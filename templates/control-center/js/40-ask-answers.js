/* ── Ask's written answers (42-ask.js): the questions people ask most about the engine, each answered once in plain
   words from the engine's docs, the same for every system. Each leads with the answer itself (yes, no, or what
   happens), then the why, then at most one example of what to tell your agent. A number in one is a fact the build
   read from the docs ({{node}}, {{gates}}…, ask-data.mjs), never written here. Each link is a heading of the docs, and
   test/ask.test.mjs holds every one to the docs as they are. Portuguese for each, in its order: 41-ask-portuguese.js.
   CC_ASK_COUNTED says how each number of the Status page and its sister pages is worked out. ─────────────────────── */
(function () {
  var D = 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/docs/';
  window.CC_ASK_ANSWERS = [
    {
      q: ['which side is right when figma and the code disagree', 'if figma and code disagree which one wins', 'figma says one value code says another who is right', 'does the engine suggest a direction or just flag it', 'who is right figma or the code', 'what is the source of truth figma or code', 'how does it decide which side to fix', 'when figma and code disagree which one does the engine treat as the source', 'which one is the source when they disagree', 'which does it treat as the source', 'figma and code disagree which is the source', 'which side wins', 'which one does it trust'],
      a: 'It suggests a direction. Every difference goes to the side that should change.',
      more: ['If your team has said which side is right, that decides: Figma, the code, or a split (Figma owns names and structure, the code owns values and behaviour). Otherwise Figma leads, unless the code changed since the two last agreed. A difference it can’t place is marked not sorted, never guessed.'],
      askAfter: 'That will change the suggestions based on that rule.',
      ask: 'rms-design-system-engine the code is right',
      link: D + 'audit.md#which-one-is-right'
    },
    {
      q: ['does the engine change my code', 'does the engine ever change our product code', 'does it ever change product code', 'will the engine touch our code', 'does it rewrite my components automatically', 'can the engine fix the code for me', 'does the engine fix my code by itself', 'will it edit my code', 'does it write to my project', 'can it modify my files'],
      a: 'No. It never changes code people wrote. What it finds comes back as a patch for a person to apply.',
      more: ['It may write to Figma, generated code, its own files and your issue tracker, only where your project’s settings allow it.', 'Your agent asks before a commit, a push or a setting change.'],
      link: D + 'security.md#what-it-may-change'
    },
    {
      q: ['does it change figma', 'does it write back to figma or is it read only', 'will it ever edit my figma file without asking', 'will it edit my figma file', 'does it write to figma'],
      a: 'Only if you say yes. It reads Figma, and every change it makes there can be taken back.',
      link: 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/docs/features.md#what-you-can-count-on'
    },
    {
      q: ['can i keep a difference on purpose', 'mark a mismatch as intentional', 'how do i accept a difference', 'a difference is intentional', 'ignore a difference between figma and code'],
      a: 'Yes. Tell your agent to keep it and say why. From then on it never fails a check.',
      more: ['It is saved with the reason, who decided and when.', 'If Figma or the code later changes that value, the difference opens again.', 'Only a person can keep one. The AI asks you and never writes the reason for you.'],
      askAfter: "From then on the engine stops flagging it, and the reason is recorded.",
      ask: 'rms-design-system-engine keep the chip height on purpose because the product needs a larger tap target',
      link: D + 'audit.md#differences-you-keep-on-purpose'
    },
    {
      q: ['what is the difference between debt and a kept difference', 'accept a difference as known debt', 'fix a difference later'],
      a: 'Debt is a difference you will fix later. A kept difference is one you decided to keep.',
      more: ['Accept one as debt and everything else is still checked.'],
      askAfter: "It stays listed as debt, apart from what is kept on purpose, until someone fixes it.",
      ask: 'rms-design-system-engine accept the chip radius as known debt',
      link: D + 'audit.md#differences-you-keep-on-purpose'
    },
    {
      q: ['is anything sent anywhere', 'is my code sent anywhere', 'does my code leave my computer', 'where does my data go', 'where is my data stored', 'who can see my data', 'is our code uploaded', 'is any of my data sent anywhere', 'os meus dados saem da minha maquina', 'is my figma file stored on your servers', 'is anything sent to an external server', 'does my data leave my computer', 'is it safe for our code', 'does the engine have telemetry', 'where does it run', 'does it collect telemetry or usage analytics', 'does it track usage'],
      a: 'No. The engine runs on your computer or your CI runner, with no server, no account and no telemetry.',
      more: ['It talks only to the tools you use (Figma, your code host, Notion), with your own sign-ins. Your tokens stay in your own .env file.', 'What the AI reads goes to your agent’s provider, under your own account.'],
      link: D + 'security.md#at-a-glance'
    },
    {
      q: ['how can i do a prototype', 'how do i make a prototype', 'can it build a prototype', 'prototype with our components'],
      a: 'Not yet from scratch: prototypes made from your real components are coming soon.',
      more: ['Today you can rebuild an existing page from your components, with each part’s match and what the system lacks.', 'Where your agent allows it, every UI edit an AI makes is checked as it is made, and anything your system doesn’t have is handed back.'],
      askAfter: "Your agent rebuilds the page with your real components and checks each edit.",
      ask: 'rms-design-system-engine rebuild landing.html from our design system',
      link: D + 'features.md#prototype-with-your-real-components'
    },
    {
      q: ['how do i set up the engine', 'how do i get started', 'how do we start', 'where do i start', 'how do i install it and get it running', 'set this up for my own design system', 'what does the engine need', 'set up a new project', 'command to set up a new project', 'what is the setup command'],
      a: 'Install needs Git and Node.js {{node}} or newer. Then ask your agent to set up your project.',
      more: ['It asks where your code and Figma are, and writes your ds-config.json.', 'From a terminal: rms-design-system-engine --init.'],
      askAfter: "Your agent asks where your Figma, code and docs are, then builds your first control center.",
      ask: 'rms-design-system-engine set up this project',
      link: D + 'setup.md#set-up-a-project'
    },
    {
      q: ['how do i check a component against figma', 'how do i check just one component', 'how do i check one component with the engine', 'can i audit a single component', 'check a single component', 'compare a component with figma', 'does the code match figma', 'run the parity check'],
      a: 'Open its page in the control center: its Parity area shows every difference. To check it again, ask your agent, by its name.',
      more: ['It draws the component in a real browser and compares colours, sizes, spacing, states and options with Figma, in every mode.', 'Each difference says where it is fixed: in Figma or in the code.', 'From a terminal: rms-design-system-engine --component input (or a few: input,button).'],
      askAfter: "Your agent compares it with Figma and lists each difference, with the side to change.",
      ask: 'rms-design-system-engine check the button',
      link: D + 'features.md#measure-figma-code-parity'
    },
    {
      q: ['how does the engine handle dark mode', 'are modes checked', 'does it check light and dark', 'does it check every theme'],
      a: 'Yes. Every check runs in each mode, light and dark included.',
      more: ['When two sets of modes switch together (Light and Dark, Desktop and Phone), every combination is opened in the browser too.', 'A problem that appears only in one combination is listed with that combination.'],
      link: D + 'audit.md#mode-combinations'
    },
    {
      q: ['how do i check accessibility', 'como rodo a verificacao de acessibilidade', 'run axe checks on every component', 'how do i test accessibility', 'run an accessibility check'],
      a: 'Open the Accessibility page in the control center: each component’s results against WCAG 2.2 A and AA are there. To test one again, ask your agent, by its name.',
      more: ['It is tried in a real browser, in every state and colour mode, and each failure says who fixes it.'],
      askAfter: "Your agent runs the checks and updates the Accessibility page.",
      ask: 'rms-design-system-engine check the accessibility of the button',
      link: D + 'features.md#test-accessibility'
    },
    {
      q: ['how is accessibility tested', 'does it check accessibility', 'which wcag level', 'which wcag version does the engine test', 'what version of wcag does it check', 'which version of wcag', 'is the system accessible'],
      a: 'Against WCAG 2.2 A and AA, with each component tried in a real browser, in every state and colour mode.',
      more: ['Contrast, keyboard focus, touch targets, zoom and reading needs. Each failure names its criterion and who fixes it.', 'Automated checks can’t prove full WCAG conformance, so what only a person can judge comes with short steps to check by hand.'],
      link: D + 'features.md#test-accessibility'
    },
    {
      q: ['how do i publish the control center', 'how to publish the docs site', 'como publico o site de documentacao', 'put the site on our own domain', 'share the control center with the team', 'host the control center'],
      need: /\bpublish\w*|\bpublic\w*|\bdeploy\w*|\bhost\w*|\bshar\w*|\bdomain\b|\bonline\b|\bpages\b|\blive\b|\bteam\b|\blink\b|\burl\b/i,
      a: 'Ask your agent to publish it. It goes to GitHub Pages or GitLab Pages on every push.',
      more: ['It also updates on its own when your docs change.'],
      askAfter: "Your agent publishes it and gives you the link to share.",
      ask: 'rms-design-system-engine publish the control center for the team',
      link: D + 'features.md#publish-a-living-control-center'
    },
    {
      q: ['how do i rebuild the control center', 'get the site running locally', 'build the control center', 'update the control center', 'refresh this page'],
      need: /\b(re)?buil[dt]\w*|\bregenerat\w*|\brefresh\w*|\brunning\b|\brun\b|\blocal\w*|\bupdat\w*|\bgenerat\w*|\bmake\b|\bcreat\w*|\bstale\b|\bout of date\b|\bold\b/i,
      a: 'Ask your agent to rebuild it. Only the parts your change reached are built again.',
      more: ['Once you have built it, your own copy also rebuilds after each commit and each pull.'],
      askAfter: "Your agent rebuilds the parts your change reached.",
      ask: 'rms-design-system-engine rebuild my control center',
      link: D + 'features.md#publish-a-living-control-center'
    },
    {
      q: ['what should i fix first', 'which component needs the most work', 'where do we start'],
      a: 'The Status page in the control center shows what is left, component by component. Your agent can also name the one with the most left to fix.',
      askAfter: "Your agent names the component with the most to fix, and why.",
      ask: 'rms-design-system-engine which component should I fix first?',
      link: D + 'features.md#measure-figma-code-parity'
    },
    {
      q: ['can i trust the results', 'what if a check fails to run', 'are the checks reliable'],
      a: 'Yes. A check that could not run says Not run, never Pass.',
      more: ['Every check is tested with a mistake planted on purpose.'],
      link: D + 'features.md#what-you-can-count-on'
    },
    {
      q: ['does it work with cursor', 'is there an api for the engine', 'does the engine have an api', 'how do i connect it to cursor', 'ask it questions from my editor', 'can other ai tools use it', 'does it work outside claude code', 'can i use it through mcp'],
      a: 'Yes. Cursor, Codex and other tools with a terminal use the same commands.',
      more: ['Tools with no terminal, such as prototyping tools, reach it through MCP.'],
      link: D + 'setup.md#in-other-ai-tools'
    },
    {
      q: ["what can i ask", "what can i ask next", "what else can i ask", "give me the top questions to ask", "what should i ask", "what questions can i ask", "top questions to ask a design system engineer", "what are good questions to ask", "give me example questions", "what can you answer", "help me with questions to ask"],
      a: "Ask about a component, a token, the system’s health or how the engine works. Pick one to try:",
      examples: ["Which component do I use for a list of records?", "What props does the button take?", "Which token is the error colour?", "Which components fail accessibility?", "Why is Parity high when few components are complete?", "How do I record a decision?"]
    },
    {
      q: ["how do i write documentation", "how to write documentation", "how is the documentation written", "how are the docs written", "how do i document a component", "where do i write the guidelines", "how do i write when to use a component", "where do we write docs", "how do we write the docs"],
      a: "Write it where your docs already live: your docs pages, Figma’s descriptions or comments in the code.",
      more: ["The engine reads all three, and the Documentation page shows what each component is still missing.", "It also drafts what it can, for a person to approve."],
      askAfter: "Your agent scores each page for how well an agent can follow it, and says what to add.",
      ask: "rms-design-system-engine rate our guidelines for agents",
      link: D + "documentation.md#maintain-usage-guidelines"
    },
    {
      q: ["how do i approve a draft", "how do i approve something", "who approves the drafts", "who needs to approve the drafts", "where are the drafts", "how do i accept a draft", "how do i approve a proposal"],
      a: "Open the Documentation page: drafts show as Drafted, to approve, with the request to send to your agent.",
      more: ["Nothing is written until you ask, and the next run reads what you approved.", "A proposal from how products use the system is accepted or rejected by a person, with the reason."],
      link: D + "documentation.md#props-that-say-nothing-and-drafts-to-approve"
    },
    {
      q: ["how do i create a component", "how do i make a new component", "how do i add a new component", "how do i build a new component", "how do i create a new component"],
      need: /\b(creat\w*|mak\w*|made|build\w*|add\w*|new|start\w*)\b/i,
      a: "Build it the way your system already builds components, then ask the engine to check it.",
      more: ["Ask how your system builds a component, in Figma or in the code, to get its rules.", "Having AI build it for you is coming soon."],
      askAfter: "Your agent explains the steps your system follows, from your own components.",
      ask: "rms-design-system-engine how does our system build a component in Figma?",
      link: D + "features.md#check-your-figma-library-rules"
    },
    {
      q: ["how do i create a new token", "how do i add a token", "how do i make a new variable", "how do i add a new token", "how do i create a token"],
      a: "Add it as a variable in Figma and to the code’s tokens, then run a check so both sides agree.",
      more: ["The engine can export Figma’s variables as CSS, SCSS and other formats, so the code follows Figma."],
      askAfter: "Your agent writes the token files, one per format.",
      ask: "rms-design-system-engine export the tokens from Figma in every format",
      link: D + "features.md#write-component-specs"
    },
    {
      q: ["how do i inspect a component", "how do i see a component in every state", "how do i test a component", "how do i try a component", "where is the playground", "how do i preview a component"],
      a: "Open the component’s page: it starts on its Playground, drawn from your own code in every state and mode.",
      more: ["Change its props live, and click any part to inspect its styles and tokens.", "The Playground is in early development."],
      link: D + "features.md#try-components-in-a-playground"
    },
    {
      q: ["how can i see what is missing", "what is missing", "where do i see what is missing", "what still needs to be done", "what do i need to do next", "what is left to do"],
      a: "The Status page shows it: each card splits what is left into waiting on a person and to fix.",
      more: ["Open a component to see exactly what it lacks in Figma, the code, its docs and accessibility.", "Ask which component to fix first to get the one with the most left."],
      askAfter: "Your agent names the component with the most to fix, and why.",
      ask: "rms-design-system-engine which component should I fix first?",
      link: D + "features.md#publish-a-living-control-center"
    },
    {
      q: ["how can my team be faster", "how do we go faster", "how can we save time", "how can we speed up", "how can the team work faster", "how can we be more efficient"],
      a: "Let agents do the routine checks, fix what the engine lists first, and write things down once.",
      more: ["Record decisions so nobody asks the same question twice.", "Write when to use each component, so people and agents pick the right one.", "Keep the control center published, so everyone reads the same status."],
      link: D + "features.md#what-to-ask"
    },
    {
      q: ["how do i run an audit", "how do i check everything", "how do i run a check", "how to audit the system", "how do i audit our system", "how do i run the audit"],
      a: "See the last check in the control center. To check again, ask your agent to check everything, or one component by name.",
      more: ["Every difference is listed, with which side changes."],
      askAfter: "Your agent checks Figma, the code and the docs, and updates the control center.",
      ask: "rms-design-system-engine check everything",
      link: D + "features.md#measure-figma-code-parity"
    },
    {
      q: ["how do i fix a difference between figma and code", "how do i fix a mismatch", "how do i fix parity", "how do i fix the differences"],
      a: "Say once which side is right. Then each difference says which side changes, and your agent can fix it.",
      more: ["You can also keep a difference on purpose, with a reason, or accept it as known debt."],
      askAfter: "From then on, every difference points at the side to change by that rule.",
      ask: "rms-design-system-engine the code is right",
      link: D + "audit.md#which-one-is-right"
    },
    {
      q: ["how do i deprecate a component", "how do i deprecate a token", "how do we deprecate something", "how do i mark a component deprecated"],
      a: "Mark it deprecated in the code with a date or a version, such as @since 2026-11-01.",
      more: ["Products get a warning while they move off it.", "Two releases later, every place still using it fails the check, with what replaces it."],
      link: D + "audit.md#a-deprecation-has-one-release-of-grace"
    },
    {
      q: ["how do i add a component to the code", "how do i build a figma component in code", "how do i turn a figma component into code", "how do i add a figma component to the code"],
      a: "Build it by hand for now, following how your code builds components. Turning Figma into code is coming soon.",
      more: ["Ask how your code builds a component to get its rules."],
      askAfter: "Your agent explains the pattern your code follows, from your own components.",
      ask: "rms-design-system-engine how does our code build a component?",
      link: D + "features.md#turn-figma-into-code"
    },
    {
      q: ["which components are detached", "where are components detached", "how do i find detached components", "detached instances", "show me detached components"],
      a: "The Figma file check lists each instance detached from its component, for whoever keeps the file.",
      more: ["A detach that repeats in two or more products becomes a proposal to change the system."],
      askAfter: "Your agent lists what products build by hand instead of using the system.",
      ask: "rms-design-system-engine what do our products keep working around?",
      link: D + "audit.md#the-figma-file-itself"
    },
    {
      q: ['do you automatically write documentation', 'do you write the docs automatically', 'does it write docs automatically', 'does the engine write documentation', 'does it write the docs for us', 'can it write our documentation', 'does it generate documentation', 'will it document our components', 'does it write usage guidelines', 'who writes the documentation'],
      a: 'Partly. It writes what it knows for sure, and drafts the rest for a person to approve.',
      more: ['It writes each component’s contract (props, states, tokens) from Figma and the code, and facts it read, like the element a component renders.', 'When to use a component, its role and descriptions are drafts until someone approves them, and nothing a person wrote is ever overwritten.'],
      link: D + 'documentation.md#what-the-engine-is-sure-of-it-writes'
    },
    {
      q: ['how are decisions recorded', 'how do we record a decision', 'how do we do a decision', 'how do we make a decision', 'how do i make a decision', 'how do i add a decision', 'how do we decide something', 'how to take a decision', 'where do i write a decision', 'log why we chose one pattern over another', 'where are design decisions kept', 'how do i record a decision', 'why was this decided'],
      a: 'Pick an answer on anything the control center asks you to decide. Your agent then saves it as a decision.',
      more: ['Rules to decide, Figma–code differences, parts and drafts each offer choices, like “Yes, the same prop” or “Its own component”. Send decision passes your choice to your agent, which saves the record. To change one, decide again: the newer decision replaces the old one, which is kept. For anything it hasn’t asked, tell your agent.'],
      next: ['What is waiting for me to decide?'],
      link: D + 'features.md#follow-your-teams-activity'
    },
    {
      need: /\b(ask|assistant|model|ai|llm|chatgpt|train\w*|make up|made up|chatbot)\b/i,
      q: ['which ai model is behind the ask box', 'does it train on our docs', 'does ask make up answers', 'does it make up answers if the docs dont cover something', 'how does ask work', 'is this chatgpt'],
      a: 'No AI model. Ask matches your words against this system’s own data and the engine’s docs, on your computer.',
      more: ['Nothing you type is sent anywhere or used for training.', 'When it has no answer, it says so instead of making one up.'],
      link: D + 'features.md#publish-a-living-control-center'
    },
    {
      q: ['how do i connect figma', 'where do i put the figma link', 'point it at our figma file', 'what do i need to connect figma', 'como configuro o figma', 'figma token'],
      a: 'Give it the link when you set the project up: your agent asks where your code and Figma are.',
      more: ['It reads Figma through the Figma tool you already use (figma-cli, Figma Console MCP or your agent’s Figma tool), or the Figma API with a FIGMA_TOKEN in your own .env file.', 'It only reads Figma unless you say yes to a change.'],
      askAfter: "Your agent connects your docs and reads them from then on.",
      ask: 'rms-design-system-engine set up this project',
      link: D + 'features.md#set-up'
    },
    {
      q: ['does it need a paid figma seat', 'figma api limits', 'figma quota', 'does a free figma plan work'],
      a: 'A Figma seat has a limited number of API calls a day or a month, and the engine keeps within it.',
      more: ['It skips a refresh when the file hasn’t changed, and asks each thing only once.', 'If Figma says the limit is reached, it stops, says how long to wait, and keeps what it had.'],
      link: D + 'setup.md#figma-quota'
    },
    {
      q: ['how often do the checks run', 'is it automatic or manual', 'does it run on every push', 'when does it check'],
      a: 'Whenever you ask, and on every push once your team’s CI job is set up.',
      more: ['Your own copy of the control center rebuilds after each commit and each pull.'],
      askAfter: "Your agent publishes it and gives you the link to share.",
      ask: 'rms-design-system-engine publish the control center for the team',
      link: D + 'features.md#publish-a-living-control-center'
    },
    {
      q: ['does it block my build', 'can it fail ci', 'does it fail a pull request', 'what happens when it finds a mismatch'],
      a: 'Only for something new: a merge or pull request that adds an accessibility blocker the last build didn’t have fails.',
      more: ['A difference you keep on purpose, or accept as known debt, never fails a check.', 'Every other difference is listed with who fixes it.'],
      link: D + 'features.md#test-accessibility'
    },
    {
      q: ['how do i update the engine', 'how do i update it when a new version comes out', 'does it update itself', 'how often does it update', 'how often does the engine update', 'how does the engine keep itself up to date', 'how does it stay up to date', 'is the engine always on the latest version'],
      a: 'It updates itself: once a day it pulls the latest version.',
      more: ['To update it by hand: rms-design-system-engine --update.', 'Setting DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1 turns that off.'],
      link: D + 'security.md#what-goes-over-the-network'
    },
    {
      q: ['does it need internet', 'does it work offline'],
      a: 'The checks run on your computer. It needs the internet only to reach the tools you use: Figma, your code host, Notion, and its daily update.',
      link: D + 'security.md#what-goes-over-the-network'
    },
    {
      q: ['how do i see all differences between figma and code', 'report of all differences', 'list every mismatch'],
      a: 'Open the component’s page in the control center: each difference says who fixes it, and its button sends the fix to your agent.',
      askAfter: "Your agent checks Figma, the code and the docs, and updates the control center.",
      ask: 'rms-design-system-engine check everything',
      link: D + 'features.md#measure-figma-code-parity'
    },
    {
      q: ['is the accessibility testing a replacement for manual testing', 'do we still need manual accessibility testing', 'screen reader testing'],
      a: 'No. Automated checks find many failures, but they can’t prove a product meets WCAG.',
      more: ['For what only a person can judge, it gives short steps to check by hand, and records who checked and when.', 'When you ask, it also listens with VoiceOver or NVDA.'],
      link: D + 'features.md#test-accessibility'
    },
    {
      q: ['what happens to a kept difference when the design changes', 'what happens to a difference i marked as intentional when it changes'],
      a: 'It opens again. Only that exact difference is kept, so a new value in Figma or the code is checked again.',
      link: D + 'audit.md#differences-you-keep-on-purpose'
    },
    {
      q: ['how do i add a new brand', 'add a second brand theme', 'create a new theme'],
      a: 'Designing a new theme over your system is coming soon. Today a brand is added in Figma and in the code’s stylesheets.',
      more: ['The engine then compares each brand in Figma with its stylesheet in the code, and checks that a brand changes only values, never structure.'],
      link: D + 'features.md#design-themes-over-your-system'
    },
    {
      q: ['what does the design system engine do', 'what does this tool do', 'what is the design system engine', 'what does this engine do for us'],
      a: 'It keeps your design system’s Figma, code and docs in step.',
      more: ['It checks your Figma library and your code against their own rules, measures every difference between them, tests accessibility, writes specs and guidelines, and publishes it all in this control center.'],
      link: D + 'features.md'
    },
    {
      q: ['does it keep the reason', 'does it keep the reason next to the token', 'reason or only the change', 'does a decision keep why', 'is the reason saved with the decision', 'decisions lost in chat', 'when it tracks a decision what does it keep', 'does it remember why we decided', 'how are decisions saved does it keep the reason', 'does it save the reason'],
      a: 'It keeps the reason. Every decision is saved with what was decided, what was ruled out, why, who decided and when.',
      more: ['A decision that names a token shows in that token\'s details, under Decisions, with why and who decided it.', 'One that names a prop gets a mark beside it in the Playground, in its own words ("Why no Large size?").', 'When a decision changes, a new record replaces it, and the old one is kept.'],
      link: D + 'documentation.md#what-the-team-already-decided'
    },
    {
      q: ['who is the engine for', 'who is it for', 'who should use the engine', 'is it for designers or developers', 'who uses the engine'],
      a: 'Design and engineering teams that keep a design system in Figma and code, and designers working on their own.',
      more: ['Design-led teams: review the library, document the system, check accessibility.', 'Design and engineering teams: keep Figma and code in step, and catch drift as both change.', 'Code-first teams: make the codebase more reliable and accessible, and keep AI-written code to your rules.'],
      link: 'https://github.com/rafaelmatosdasilva/rms-design-system-engine#who-its-for'
    },
    {
      q: ["what tech stack do you use", "what technologies does it use", "what web technologies does it use", "what does the engine run on", "what do i need to install", "what are the requirements", "what does the engine need to run", "which version of node does the engine need", "which version of node does the engine need to run", "what node version does it need", "minimum node version", "what node do i need", "which node do i need", "node version", "which frameworks does it support", "does the engine work with react", "does the engine read vue"],
      a: "It runs on Node.js {{node}} or newer, with Git, on your own computer.",
      more: ["Chrome and Firefox are optional: with them it measures components as a browser draws them.", "It reads Vue, React, Lit, Angular and plain HTML or web components, and shadcn/ui projects.", "Accessibility is tested with axe-core, in a real browser."],
      link: D + "setup.md#what-the-engine-needs-on-your-machine"
    },
    {
      q: ["what integrations do you have", "what does it integrate with", "what tools does it connect to", "does it work with notion", "does it work with confluence", "does it work with github", "does it work with gitlab", "which agents does it work with"],
      a: "Figma, your code’s Git host, your docs and your AI agent.",
      more: ["Figma: through the Figma tool you already use.", "Code: GitHub or GitLab, or the folder on your computer.", "Docs: Notion, Confluence or Markdown in your repository.", "Agents: Claude Code, Cursor and Codex, with a check on each edit."],
      link: D + "setup.md#when-a-host-refuses"
    },
    {
      q: ["how many ways can i connect to figma", "how does it connect to figma", "how does it read figma", "which figma tool does it use", "do i need the figma mcp"],
      a: "{{figmaWays}}: figma-cli, the Figma Console MCP or Figma’s own MCP server.",
      more: ["It picks the one you already have. A setting, figmaRoute, fixes one when you prefer."],
      link: D + "setup.md#good-to-know"
    },
    {
      q: ["how does the linting of the code work", "how does the code linting work", "how does lint work", "what does the linter check", "how do you lint the code"],
      a: "It reads your code once and runs {{lint}} checks on your tokens, themes and components.",
      more: ["Most findings are advice. A few stop a push, such as adding a new value written by hand.", "Each finding names the token or component to use instead."],
      link: D + "features.md#lint-your-codebase-rules"
    },
    {
      q: ["who did what in the code", "who changed what", "where is the history of changes", "who made each change", "how do i see the history"],
      a: "Each component’s page has its History, read from Git: who changed it, when and why.",
      more: ["For one component, ask “who changed the tabs last?”."]
    },
    {
      q: ["how will i know if i am following the rules of my system", "am i following our rules", "how do i know we follow the rules", "how do i check my rules", "where are the rules"],
      not: /\b(add|write|create|make) /i,
      a: "The Rules page shows each rule and how many components follow it.",
      more: ["While you work, each edit is checked as it is made, and again at each commit and pull request."]
    },
    {
      q: ["i dont know which accessibility criteria to follow", "which accessibility criteria should i follow", "what accessibility standard do you use", "which wcag level", "do i need to know wcag"],
      a: "You don’t need to know them. It checks WCAG 2.2 A and AA for you.",
      more: ["Every failure is named in plain words, with the criterion it breaks and whether to fix it in Figma or the code."],
      link: D + "test-accessibility.md"
    },
    {
      q: ["if i fix all the documentation issues will the agent follow it", "will the agent follow the documentation", "will agents follow our docs", "does the agent follow the guidelines", "how do i make agents follow the system"],
      a: "Mostly. Agents read your docs first, and every edit is checked against them.",
      more: ["What fails a check goes back to the agent to fix, and a person approves the change at the end.", "Written docs are what the checks hold agents to, so a gap in the docs is a gap in the checks."],
      link: D + "setup.md#which-layers-keep-an-agent-inside-your-system"
    },
    {
      q: ["how do you make sure the documentation is followed when doing prototypes", "will prototypes follow the docs", "are prototypes checked", "do prototypes use real components"],
      a: "Each edit of a prototype is checked as it is made, so nothing invented gets past.",
      more: ["Prototypes use only your real components. What the system lacks becomes a request.", "Building prototypes from scratch is coming soon."],
      link: D + "features.md#prototype-with-your-real-components"
    },
    {
      q: ["what safeguards are there", "what guardrails are there", "what guardrails do you have", "how do you keep agents in line", "what stops an agent from breaking things", "what are the safeguards"],
      a: "Five layers keep an agent inside your system.",
      more: ["It reads your contracts and docs before it builds.", "It can ask the system anything while it works.", "Each edit is checked, and again at each commit and push.", "A second model can review a change on request.", "A person approves the change before it merges."],
      link: D + "setup.md#which-layers-keep-an-agent-inside-your-system"
    },
    {
      q: ["what gates do you have", "how many gates are there", "what are the audit gates"],
      a: "The audit has {{gates}} gates, from “{{gateFirst}}” to “{{gateLast}}”.",
      more: ["Each gate covers one kind of check: token values, props, states, icons, motion, and how it renders in a browser."],
      link: 'https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/reference/gates.md'
    },
    {
      q: ["can this help me write code", "can it write code for me", "can it generate code", "can it turn figma into code"],
      a: "Yes, from Figma. It says what to build first and gives the exact lines for each component.",
      more: ["On request it writes the starting files, handed back for you to apply.", "Turning a whole Figma system into code is coming soon."],
      link: D + "creation.md#what-it-does-with-no-code-yet"
    },
    {
      need: /\b(make|draw|creat\w*|build|turn|generat\w*|push|writ\w*|fazer|criar|desenhar|gerar)\b/i,
      q: ["if i only have code can this make figma for me", "can it make figma from code", "can it draw my components in figma", "can it turn code into figma", "can it create figma components from code"],
      a: "Not yet. Turning code into Figma is coming soon.",
      more: ["Today it lists each component only the code has, with its props and tokens, ready to build in Figma."],
      link: D + "features.md#turn-code-into-figma"
    },
    {
      q: ["does the audit use ai or spend tokens", "does the audit use ai", "does it use ai", "is there ai in the checks", "can i run the audit without spending any tokens", "does the audit cost ai tokens", "is the audit done by ai", "does it need an llm to run the checks", "does running the engine burn ai tokens", "does the engine burn tokens when it runs", "does a run spend ai tokens"],
      need: /\b(ai|tokens?|llm|models?|credits?|ia)\b/i,
      a: "No. The audit is the engine's own code: run from a terminal, a git hook or CI, it spends no AI tokens.",
      more: ["Asked through Claude Code or another agent, the agent only spends tokens to start it and tell you the result.", "With a Figma token in your .env, reading Figma is the engine's own code too."],
      link: D + "setup.md#from-the-terminal"
    },
    {
      q: ["how does the audit work", "what does the audit do", "how does an audit run", "what happens in an audit", "how does it compare figma and code", "how does the engine compare figma and the code", "how does it know figma and code differ"],
      a: "It reads Figma and your code, compares them, and runs its checks on both.",
      more: ["Every difference says which side should change.", "See the last result on the Status page."],
      link: D + "audit.md"
    },
    {
      q: ["where do i put a script that runs after every engine update", "run my own script after each engine update", "i want to run our script after every engine update where do i put it", "hook a script into engine updates"],
      need: /\bscripts?\b/i,
      a: "Put the script, executable, in ~/.config/rms-engine/after-update.d/.",
      more: ["It runs each time the engine updates, with RMS_ENGINE set to the engine that moved on. The folder stays on your computer."],
      link: D + "collaboration.md#see-a-change-in-seconds"
    },
    {
      q: ["when do the checks run", "when are the checks run", "how often do the checks run", "when does the engine check", "do the checks run automatically", "when does it check my work", "when do the gates run", "are checks run on every commit"],
      need: /\b(checks?|gates?|check|audit\w*)\b/i,
      a: "When you ask, on each edit an agent makes, and on each commit, push and pull request.",
      more: ["Each edit an agent makes is checked as it is made. A commit warns about what it adds, a push stops while one is left, and a pull request is checked by the engine's CI job once your team sets it up."],
      ask: "rms-design-system-engine check everything",
      askAfter: "That runs every check now and refreshes the control center.",
      link: D + "audit.md#a-commit-warns-a-push-refuses"
    },
    {
      q: ["is it free", "is the engine free", "do i need to pay for it", "how much does it cost", "how much does the engine cost", "what does the engine cost", "is it open source", "what licence does it have"],
      need: /^(?!.*\b(team|designer|developer|salary|year|month|component|seat|figma)\b).*\b(free|pay|paid|open source|licen[cs]e|price|pricing|costs?)\b/i,
      a: "Nothing. The engine is open source, under the MIT License.",
      more: ["Figma and your AI agent have their own plans."],
      link: "https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/LICENSE"
    },
    {
      q: ["which frameworks does it support", "which frameworks can the engine read", "what frameworks does the engine read", "which frameworks does the engine understand", "does it work with react and angular or only vue", "does it only work with vue", "what frameworks does it work with", "does it work with react", "does it work with angular", "does it work with vue", "does it support web components", "does it support lit"],
      need: /\b(frameworks?|react|angular|vue|lit|web components?)\b/i,
      a: "Vue, React, Angular and Web Components (Lit and plain custom elements).",
      more: ["Props, slots and events are read the same way, whichever framework wrote them."],
      link: D + "README.md"
    },
    {
      q: ["can i run it in github actions", "does it run in gitlab ci", "can it run in ci", "does it run in our pipeline"],
      need: /\b(actions|ci|pipelines?)\b/i,
      a: "Yes. It runs in GitHub Actions, GitLab CI or any runner with Node.js.",
      more: ["Ask your agent to set the job up: each pull or merge request is then checked."],
      ask: "rms-design-system-engine check every pull request in CI",
      askAfter: "Your agent writes the CI job for you to review.",
      link: D + "audit.md#a-commit-warns-a-push-refuses"
    },
    {
      q: ["who built this engine", "who made this engine", "who made the engine", "who is behind the engine", "who maintains the engine", "who maintains the engine and decides what gets built", "who decides what gets built in the engine", "who is the maintainer"],
      need: /\bwho\b.*\b(built|made|makes|created|behind|maintains?|wrote|decides?|owns)\b.*\b(engine|tool|built)\b|\bmaintainers?\b/i,
      a: "Rafael Matos da Silva built it, as open source.",
      more: ["He is its one maintainer: he decides what is built, reviews every change and publishes the releases."],
      link: "https://github.com/rafaelmatosdasilva/rms-design-system-engine"
    },
    {
      q: ["does the engine need an account", "do i need an account", "do i have to sign up", "do i need to log in to the engine"],
      need: /\b(need|needs|require[sd]?|create|have to|must|without)\b.*\b(account|sign ?up|log ?in|register)\b/i,
      a: "No. The engine has no account and no server.",
      more: ["It uses the sign-ins you already have for Figma, your code host and Notion."],
      link: D + "governance.md"
    },
    {
      q: ["how do i stop the engine updating itself", "how do i turn off the self update", "how do i disable the automatic update", "stop the engine from updating automatically", "stop the daily update", "turn off auto update", "disable auto update", "how can i stop it from updating itself every day", "prevent the engine from updating itself", "switch off the daily update", "can i switch off the daily update", "turn off the daily update", "stop auto updates"],
      need: /\bupdat\w*|\bupgrad\w*|\bversion\b/i,
      a: "Set DESIGN_SYSTEM_ENGINE_NO_AUTO_UPDATE=1. That turns the daily self-update off.",
      more: ["To update by hand when you choose: rms-design-system-engine --update.", "It never updates itself on CI, or when the install has local changes."],
      link: D + "setup.md#staying-up-to-date"
    },
    {
      q: ["how do i check the install", "is the engine installed correctly", "how do i check my engine install is healthy", "how do i know the install works", "check the installation", "is my install broken", "verify the installation", "which command checks the install"],
      need: /\binstall\w*\b|\bdoctor\b/i,
      a: "Run rms-design-system-engine --doctor. It checks the install, axe-core included.",
      more: ["In a project it also says how many layers of the agent harness are on.", "rms-design-system-engine --version tells you if you are behind."],
      link: D + "setup.md#staying-up-to-date"
    },
    {
      q: ["how do i install the engine", "how to install the engine", "how do i install it", "how do i get the engine installed on my machine", "how do i set the engine up on my computer", "what is the install command", "how do i install it on a mac", "how do i install it on linux", "install command", "where do i download the engine"],
      need: /\binstall\w*\b|\bdownload\w*\b/i,
      a: "Run the installer in a terminal. It needs Git and Node.js {{node}} or newer.",
      more: ["On a Mac or Linux: curl -fsSL https://raw.githubusercontent.com/rafaelmatosdasilva/rms-design-system-engine/main/install.sh | bash", "On Windows, install from PowerShell instead.", "Then ask your agent to set up your project."],
      link: "https://github.com/rafaelmatosdasilva/rms-design-system-engine/blob/main/README.md"
    },
    {
      q: ["does the engine work on windows", "does it run on windows", "how do i install it on windows", "install the engine on windows", "is windows supported", "can i use it on windows", "does it work with wsl", "windows install command"],
      need: /\bwindows\b|\bpowershell\b|\bwsl\b/i,
      a: "Yes. On Windows, install it from PowerShell, with no administrator needed.",
      more: ["irm https://raw.githubusercontent.com/rafaelmatosdasilva/rms-design-system-engine/main/install.ps1 | iex", "It finds Chrome or Edge where Windows installs them.", "WSL is Linux: inside it, use the bash installer."],
      link: D + "setup.md#on-windows"
    },
    {
      q: ["what do i lose without chrome", "do i need chrome", "does the engine need chrome", "what happens if chrome is not installed", "no chrome on my machine what do i lose", "can it run without chrome", "can it run without a browser", "is chrome required", "what if google chrome is not on my computer"],
      need: /\bchrome\b|\bchromium\b|\bbrowsers?\b/i,
      a: "Chrome is optional. Without it, nothing is measured as a browser draws it.",
      more: ["Rendered parity, the accessibility check and every picture are skipped.", "The code is still read, with no browser.", "To use a Chrome you already keep, point CHROME_PATH at it."],
      link: D + "setup.md#what-the-engine-needs-on-your-machine"
    },
    {
      q: ["which browsers does it check in", "which browsers does the engine support", "does it test in firefox", "does it test in safari", "browsers the engine can check in", "does it check firefox and safari", "which browsers are tested", "does it work in edge", "does the engine support safari", "does it support firefox", "is safari supported", "is firefox supported", "safari support"],
      need: /\b(browsers?|firefox|safari|webkit|edge)\b/i,
      a: "Chrome, and Firefox and Safari as well when they are there.",
      more: ["Each value is drawn again in Firefox whenever it is installed, and in WebKit, Safari’s engine.", "Chrome stays the browser the contract is held to: a difference in another browser is advisory, yours to decide.", "On Windows, Edge draws pages with the same engine as Chrome."],
      link: D + "audit.md#in-the-browser"
    },
    {
      q: ["which typescript version does the engine need", "typescript version the engine wants", "does it need typescript", "what version of typescript", "is typescript required", "does it work with typescript 7"],
      need: /\btypescript\b|\btsx?\b|\bjsx\b/i,
      a: "TypeScript 5, and it is optional.",
      more: ["Without it, your components’ JSX and props are read from their text alone, so fewer components are understood.", "A project with its own typescript 5 is already fine. Otherwise: npm i -g typescript@5.", "Ask for version 5 by name: a plain install gives version 7, which reads no JSX."],
      link: D + "setup.md#what-the-engine-needs-on-your-machine"
    },
    {
      q: ["where does the engine write its output", "which folder does the engine write to", "where is the control center file", "where is the control center html written", "where are the engine’s output files", "which folder does the engine dump its output in", "where is the output folder", "where do i find the control center on disk", "where is the control center", "where are the results saved", "where are the results stored", "where do the results go", "where does it save its files"],
      need: /\b(where|folders?|director(y|ies)|paths?|disk)\b/i,
      a: "In .design-system-engine-out, in your project. The control center is .design-system-engine-out/control-center/index.html.",
      more: ["Its logs and the open requests are written there too."],
      link: D + "collaboration.md"
    },
    {
      q: ["how do i export the tokens", "can i export the tokens as scss", "export the tokens to css", "tokens out as scss what do i ask", "can i get the tokens as css variables", "how do i download the tokens", "export tokens for style dictionary", "export tokens for tokens studio", "can i get the tokens as json"],
      need: /\b(export\w*|download\w*|scss|sass|css|style dictionary|tokens studio|dtcg|json|wordpress)\b/i,
      a: "The Tokens page’s Export button gives them in your own token file, or as CSS, SCSS, DTCG JSON, Style Dictionary, Tokens Studio or WordPress.",
      more: ["From a terminal, with no project: rms-design-system-engine --export-tokens \"<Figma link>\" --as scss.", "That writes _tokens.scss in ./tokens/: a $variable per token, in its first mode."],
      link: D + "documentation.md#the-tokens-straight-from-figma-with-no-project"
    },
    {
      q: ["how do i export a theme in our own format", "can i get a theme in the same format as our files", "how do i replace our theme file with the one i made", "download the theme as our own token file", "how do i put a theme i made in our code", "export the theme in the format we already use"],
      need: /\b(format|files?|code|replace)\b/i,
      a: "On the Themes page, open the theme’s menu, then Download tokens. The first choice is your own file, by its real name.",
      more: ["It keeps your names, order, comments and units. Only the values you changed are different.", "Put it in the place of the old file. A new theme is a file of its own, to add to brands.css in ds-config.json.", "When your file cannot be given back, the menu says why."],
      link: D + "documentation.md#a-theme-in-your-own-token-files"
    },
    {
      q: ["where do i put my figma token", "where does the engine keep my api tokens", "where is the figma token stored", "where do i put the gitlab token", "where are my credentials stored", "does the engine store my access token", "how are api keys kept", "where does my figma api key go"],
      need: /^(?=.*\b(where|stor\w*|keeps?|kept|sav\w*|put)\b)(?=.*\b(api|figma|gitlab|github|notion|access|personal|secrets?|credentials?|passwords?|keys?)\b)/i,
      a: "In a .env file in the folder you run the engine from, kept out of git.",
      more: ["Each token is sent only to its own host and never printed.", "The least each needs: GITLAB_TOKEN with read_api to read, and a Figma token that reads files.", "None is required: your own git access reads your code host, and figma-cli or your agent’s Figma tool reads Figma."],
      link: D + "security.md#tokens"
    },
    {
      q: ["how do i take back a change in figma", "can i undo a change the engine made in figma", "it changed something in figma how do i go back", "revert what the engine wrote to figma", "undo a figma change", "how do i roll back a change in figma", "can a figma change be undone", "how do i undo what it did in figma"],
      need: /^(?=.*\bfigma\b)(?=.*\b(undo\w*|undone|revert\w*|tak\w* back|go(ing)? back|roll\w* back|restor\w*|put back)\b)/i,
      a: "Every change the engine writes to Figma records what it replaced, so it can be taken back.",
      more: ["It lists what the way back puts back, step by step, and runs it only after you say yes.", "If part of a change cannot be put back, the way back changes nothing and says why."],
      link: D + "audit.md#taking-a-change-in-figma-back"
    },
    {
      q: ["is the engine soc 2 certified", "is it iso 27001 certified", "does it have soc 2", "is it gdpr compliant", "what compliance does the engine have", "is it hipaa compliant", "which security certifications does it hold", "soc2"],
      need: /\b(soc ?2|iso ?27001|gdpr|hipaa|complian\w*|certif\w*)\b/i,
      a: "No certificate is held: there is no service to certify.",
      more: ["SOC 2 and ISO 27001: the engine is software you run, so your own controls apply to it as to any tool on your machines.", "GDPR: it collects and processes no personal data of its own.", "HIPAA: not applicable, it is not built to read or store health data."],
      link: D + "security.md#compliance"
    },
    {
      q: ["how do I refresh from Figma even when the file has not changed", "force a refresh from Figma", "the Figma file did not change but I want to refresh anyway", "refresh the snapshots again without waiting", "it skips the refresh, how do I force it", "make it read Figma again", "how do I force a new read of Figma"],
      need: /\b(anyway|forc\w*|again|skip\w*|(has|have|did|does|is|was) ?(not|n.?t) (been )?chang\w*|unchanged|even (if|when|though))\b/i,
      a: "Run FIGMA_REFRESH=force rms-design-system-engine. It reads Figma again even when the file has not changed.",
      more: ["Without it, a refresh is skipped while the file is the same as at the last complete one."],
      link: D + "setup.md#figma-quota"
    },
    {
      q: ["what is the keyboard shortcut for search", "keyboard shortcut to open the search", "which keys open the search", "is there a shortcut for search", "search hotkey", "how do i open search with keyboard", "what key opens the search", "shortcut to search the control center"],
      need: /^(?![\s\S]*\b(figma|sketch|photoshop|excel|vs ?code)\b)[\s\S]*\b(shortcuts?|hotkeys?|keys?|ctrl|cmd)\b/i,
      a: "Press /, or Ctrl K (Cmd K on a Mac). It opens the search from any page.",
      more: ["The whole control center is reachable without a pointer."],
      link: D + "collaboration.md#the-keyboard"
    },
    {
      q: ["which hosts does the engine need", "what do i allow through the firewall", "which domains does the engine call", "our firewall is strict which hosts does it need", "which host does axe-core come from", "which urls should our proxy allow", "what is the allowlist for the engine", "does it work behind a firewall"],
      need: /\b(firewalls?|hosts?|domains?|allow ?list\w*|whitelist\w*|prox(y|ies)|urls?)\b/i,
      a: "Only the hosts of the services you use: Figma, your code host, Notion, and GitHub for the install and the daily update.",
      more: ["Figma: api.figma.com and www.figma.com.", "Your GitLab host, or github.com, api.github.com and raw.githubusercontent.com.", "axe-core, once: cdnjs.cloudflare.com, with registry.npmjs.org as its fallback.", "The docs list every host for an IT team to allow, the web fonts’ included."],
      link: D + "security.md#allow-it-through-a-firewall"
    },
    {
      q: ["can i install the control center as an app", "install the control center as an app", "is there a desktop app", "can i add the control center to my dock", "can it be installed like an app", "does the control center work as a pwa", "add the control center to my taskbar", "pin the control center to the taskbar", "control center on my desktop", "open the control center from the dock"],
      need: /\b(apps?|pwa|dock|taskbar|desktop)\b/i,
      a: "Yes. Install it from Chrome: Install in the address bar, or the menu’s Cast, save and share.",
      more: ["It then opens from your Dock or taskbar like any app, under your system’s name.", "It installs from the published page or localhost, never from a file opened from disk."],
      link: D + "collaboration.md#install-it-as-an-app"
    },
    {
      q: ["is there an llms.txt", "which file should ai tools read to learn about our system", "does it write an llms.txt", "what do i give an ai agent to read", "how does an ai agent read the control center", "is there a machine readable version of the control center", "can an agent read the control center", "where is llms.txt"],
      need: /\b(llms?|agents?|ai|machines?|claude|cursor|copilot|codex|chatgpt)\b/i,
      a: "llms.txt, beside the control center’s index.html, with one file per component in c/.",
      more: ["Every build writes them from the same data the page is drawn from, so they cannot drift from it.", "A component’s file holds how to write it, its props, its rules, the tokens it uses and its accessibility."],
      link: D + "collaboration.md#read-by-machines-too"
    },
    {
      q: ["what is a contract", "what does a component contract hold", "what is in a contract", "what is a component contract", "what does a contract contain", "what are contracts for", "what is the contract of a component"],
      need: /^(?!.*\bwhich component\b)(?=.*\b(what|explain|define|meaning|mean)\b).*\bcontracts?\b/i,
      a: "One contract per component: its props, variants, states, tokens and the components it nests, from Figma and the code.",
      more: ["Developers and AI agents build from it without guessing.", "Contracts are rewritten on every run."],
      link: D + "features.md#write-component-specs"
    },
    {
      q: ["can i run the engine without an ai agent", "can i run the engine with no ai agent at all", "does it work without claude", "do i need an ai agent to use it", "can i use it without ai", "does it need claude code", "can i use the engine without an agent", "do i need claude to run the engine", "do i need claude to run it", "can i run it without claude", "does the engine run without an agent"],
      need: /\b(without|with no|no|needs?|requires?|required)\b.*\b(agents?|ai|claude|llm|models?)\b/i,
      a: "It runs with no agent: the engine’s own command works from any terminal, and then nothing spends AI tokens.",
      more: ["Every check, every answer and the control center are the engine’s own code.", "An agent is needed only to apply a fix beyond the patch the engine offers, or to generate something new."],
      link: D + "setup.md#from-the-terminal"
    },
    {
      q: ["does it test with voiceover", "does it work with voiceover", "can the engine check a component with a real screen reader", "does it test with nvda", "can it listen with a real screen reader", "does it use a real screen reader", "can it run voiceover on our components"],
      need: /\b(voiceover|nvda|jaws|real screen ?readers?|listen\w*)\b/i,
      a: "Yes, when you ask. VoiceOver on a Mac or NVDA on Windows is moved through each control of each component.",
      more: ["What it said is held against the name, role and states the browser gives.", "It is a measurement of one reader, shown on the 4.1.2 row."],
      askAfter: "You get what VoiceOver said on each control.",
      ask: "rms-design-system-engine listen to our components with VoiceOver",
      link: D + "features.md#test-accessibility"
    },
    {
      q: ["what is the intent layer", "what is an intent layer", "what do they mean by intent layer", "intent layer meaning", "explain the intent layer", "what does intent layer mean"],
      need: /\bintent\b/i,
      a: "Your intent layer says why each piece exists and how to use it.",
      more: ["It is read on every run: DSDS or Markdown pages in GitLab, GitHub or a folder of your project, pages in Notion or Confluence, or your Figma library’s guideline files.", "When the layer changes, the control center follows."],
      link: D + "collaboration.md#the-intent-layer"
    },
    {
      q: ["how do i pin a figma component to its code file", "which setting pins a figma component to its code file by hand", "how do i tell the engine which code file a figma component is", "how do i map a figma component to a code file by hand", "the engine paired a component with the wrong file how do i fix it", "how do i pair a figma component with its code file myself"],
      need: /\bcomponentfiles\b|\b(pin|pins|pinned|pair|pairs|paired|pairing|map|maps|mapped|mapping)\b[\s\S]*\bfiles?\b/i,
      a: "Set componentFiles in ds-config.json. It pins a Figma component to its code file by hand, and it always wins over the pair the engine finds by itself.",
      more: ["Without it, the engine pairs each Figma component with a code file by its name and other signs, and shows a weak pair as proposed, for you to confirm or pin."],
      link: D + "README.md#which-code-file-is-each-figma-component"
    },
    {
      q: ["how do i turn off the install count", "how do i stop my install from being counted", "does the engine count installs", "is my install counted", "how do i opt out of the install count", "how do i disable the install counter"],
      need: /\bcount\w*\b[\s\S]*\binstall\w*|\binstall\w*[\s\S]*\bcount\w*/i,
      a: "Set DESIGN_SYSTEM_ENGINE_NO_COUNT=1 when you install. The install is then not counted, and is the same in every other way.",
      more: ["Counting is one anonymous download of a small public file, made once by the installer. It carries nothing about you or your project.", "An install on CI is never counted."],
      link: D + "security.md#counting-installs"
    },
    {
      q: ['how do i add my own rule', 'how do i add a rule', 'how do we add our own rules', 'can i write my own rules', 'where do i write a rule', 'how do i create a new rule', 'can we add custom rules', 'how do i make the engine check our own rule'],
      a: 'Write it as a line on the component’s page in your guidelines. The next build reads it.',
      more: ['Mark it must and name exactly what it holds (“do not put a tile inside a panel”), and it becomes a check by itself. A looser rule, or one marked should, is asked about first.', 'The Rules page then shows it, with how many components follow it.'],
      link: D + 'documentation.md#what-the-team-already-decided'
    }
  ];
})();
// How each number is worked out: a title, a few lines, the docs for the rest.
window.CC_ASK_COUNTED = {
  footer: { en: ['The big number counts checks. The footer counts components that pass every check.', ['A component with even one open check is not complete.', 'So most checks can match while few components are complete.']],
            pt: ['O número grande conta verificações. O rodapé conta componentes que passam em todas.', ['Um componente com uma só verificação em aberto não está completo.', 'Por isso a maioria das verificações pode coincidir com poucos componentes completos.']] },
  rounding: { en: ['Every percentage is rounded down, so 100% only ever means everything is done.', ['A share above zero that rounds to nothing shows as <1%.']],
              pt: ['As percentagens são arredondadas para baixo, por isso 100% só quer dizer que está tudo feito.', ['Uma parte acima de zero que arredonda para nada aparece como <1%.']] },
  status: { en: ['Each Status card shows how much of its work is done, rounded down.', ['Parity: checks where Figma and the code match.', 'Code: components built in the code.', 'Documentation: what people have written.', 'Accessibility: WCAG criteria no component fails.']],
            pt: ['Cada cartão do Estado mostra quanto do seu trabalho está feito, arredondado para baixo.', ['Paridade: verificações em que o Figma e o código coincidem.', 'Código: componentes construídos no código.', 'Documentação: o que as pessoas escreveram.', 'Acessibilidade: critérios WCAG que nenhum componente falha.']] },
  Parity: { en: ['Parity is the share of checks where Figma and the code match.', ['Each property, token and value compared is one check.', 'A difference kept on purpose counts as a match.', 'Components only one side has are not counted.']],
            pt: ['A paridade é a parte das verificações em que o Figma e o código coincidem.', ['Cada propriedade, token e valor comparado é uma verificação.', 'Uma diferença mantida de propósito conta como coincidência.', 'Os componentes que só um lado tem não contam.']] },
  Code: { en: ['Code is the share of components that exist in the code.', ['Built: the code has a file for it.', 'Unsure: a file was suggested and nobody confirmed it yet.', 'Missing: no file, or only a CSS class.']],
          pt: ['O código é a parte dos componentes que existem no código.', ['Construído: o código tem um ficheiro para ele.', 'Incerto: foi sugerido um ficheiro que ninguém confirmou.', 'Em falta: nenhum ficheiro, ou só uma classe CSS.']] },
  Documentation: { en: ['Documentation is the share of each component\'s documentation that people have written.', ['It counts what it is, when to use it, examples and descriptions.', 'What the engine writes itself is not counted.', 'Text that is too thin counts as to review.']],
                   pt: ['A documentação é a parte da documentação de cada componente que as pessoas já escreveram.', ['Conta o que é, quando usar, exemplos e descrições.', 'O que o motor escreve sozinho não conta.', 'Texto demasiado curto conta como a rever.']] },
  Accessibility: { en: ['Accessibility is the share of WCAG 2.2 A and AA criteria that no component fails.', ['One failing component means the criterion is not met.', 'Criteria that only need a check by hand count as to review.', 'Components not tried yet are not counted.']],
                   pt: ['A acessibilidade é a parte dos critérios WCAG 2.2 A e AA que nenhum componente falha.', ['Um componente a falhar chega para o critério não estar cumprido.', 'Os critérios que só precisam de uma verificação manual contam como a rever.', 'Os componentes ainda não testados não contam.']] },
  rules: { en: ['A rule is done when nothing breaks it.', ['To fix: something breaks it, and 80% or more follow it, or the team made it the rule.', 'To decide: fewer than 80% follow it and the team has not said.', 'Follow it shows how many follow the rule.']],
           pt: ['Uma regra está feita quando nada a quebra.', ['A corrigir: algo a quebra, e 80% ou mais seguem-na, ou a equipa decidiu que é a regra.', 'A decidir: menos de 80% a seguem e a equipa ainda não disse.', 'Segue-a mostra quantos seguem a regra.']] },
  documentation: { en: ['Each card shows how many documentation pages are complete in that place.', ['A page counts in each place it is written: the intent layer, Figma, the contract.', 'It counts pages, not components, so it differs from the Status card.']],
                   pt: ['Cada cartão mostra quantas páginas de documentação estão completas nesse sítio.', ['Uma página conta em cada sítio onde está escrita: a camada de intenção, o Figma, o contrato.', 'Conta páginas, não componentes, por isso é diferente do cartão do Estado.']] },
  accessibility: { en: ['Level A and Level AA show the share of WCAG criteria no component fails.', ['Level AA includes the level A criteria, as WCAG does.', 'It is the same number as the Status page\'s Accessibility card.']],
                   pt: ['O Nível A e o Nível AA mostram a parte dos critérios WCAG que nenhum componente falha.', ['O Nível AA inclui os critérios do nível A, como o WCAG.', 'É o mesmo número do cartão de Acessibilidade do Estado.']] },
  other: { en: ['Ready to fix means something in the component\'s parity, accessibility or documentation needs fixing.', ['The number in brackets is everything still open.', 'Needs a decision means only a person\'s answer is left.']],
           pt: ['Pronto a corrigir quer dizer que algo na paridade, acessibilidade ou documentação do componente precisa de correção.', ['O número entre parênteses é tudo o que ainda está em aberto.', 'Precisa de decisão quer dizer que só falta a resposta de uma pessoa.']] }
};
