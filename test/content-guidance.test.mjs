// Copy held to the content guidance a team writes in its intent layer (content-guidance.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentGuidance, copyFindings, textsOfTree, ruleOf, textsOfMarkup, copyCheck } from '../lib/content-guidance.mjs';

// An invented team's intent layer: a content page, a component page with a writing section, and a page about nothing of
// the kind.
const intent = { entities: [
  { name: 'Content', kind: 'foundation', layer: 'foundations', rules: [{ text: 'Use "sign in", not "log in".' }, { text: 'Avoid "please" and "simply".' }, { text: 'Buttons start with a verb.' }, { text: 'Errors never blame the person.' }, { text: 'Write in sentence case.' }, { text: 'Sound like a helpful colleague.' }] },
  { name: 'Dialog', kind: 'component', layer: 'components', rules: [{ text: 'A dialog has one main action.' }], sections: [{ title: 'Writing', text: 'Never write "oops".' }] },
  { name: 'Grid', kind: 'foundation', layer: 'foundations', rules: [{ text: 'Use 12 columns.' }] },
] };

test('the lines a check can hold become rules, in the team\'s words and with their page; the rest is said, never guessed', () => {
  const { rules, unread } = contentGuidance(intent);
  assert.deepEqual(rules.map((r) => [r.kind, r.page]), [['term', 'Content'], ['term', 'Content'], ['verb', 'Content'], ['blame', 'Content'], ['case', 'Content'], ['term', 'Dialog']]);
  assert.deepEqual(rules[0].avoid, ['log in']);
  assert.equal(rules[0].use, 'sign in');
  assert.deepEqual(rules[1].avoid, ['please', 'simply']);
  assert.deepEqual(unread.map((u) => u.text), ['Sound like a helpful colleague.'], 'a voice no check can hold is listed as such');
  assert.ok(!rules.some((r) => r.page === 'Grid') && !unread.some((u) => u.page === 'Grid'), 'a page about something else is not content guidance');
  assert.equal(ruleOf('Prefer "save" over "submit"').use, 'save');
});

test('a prototype\'s copy held to them: each finding names the rule and the page it comes from', () => {
  const tree = { component: 'Page', children: [
    { component: 'ButtonPrimary', props: { label: 'Log in' } },
    { component: 'Button', props: { label: 'Your account' } },
    { component: 'ErrorMessage', props: { text: 'You entered an invalid email' } },
    { component: 'Heading', props: { text: 'Recent Orders Overview' } },
    { component: 'Text', props: { text: 'Please wait' } },
    { component: 'Button', props: { label: 'Save changes' } },
  ] };
  const texts = textsOfTree(tree);
  assert.deepEqual(texts.map((t) => [t.text, t.role]).slice(0, 3), [['Log in', 'button'], ['Your account', 'button'], ['You entered an invalid email', 'error']]);
  const found = copyFindings(texts, contentGuidance(intent).rules);
  const said = found.map((f) => f.message);
  assert.ok(said.some((m) => /"Log in" says "log in", which Content says to avoid: say "sign in"/.test(m)));
  assert.ok(said.some((m) => /the button "Your account" does not start with a verb/.test(m)));
  assert.ok(said.some((m) => /the error "You entered an invalid email" blames the person/.test(m)));
  assert.ok(said.some((m) => /"Recent Orders Overview" is in title case/.test(m)));
  assert.ok(said.some((m) => /"Please wait" says "please"/.test(m)));
  assert.ok(!said.some((m) => /Save changes/.test(m)), 'a verb, in sentence case, with no term to avoid, is clean');
  assert.ok(found.every((f) => f.page && f.rule), 'each names where it comes from');
});

test('a code page\'s copy is read from its markup, and the check says what it held the copy to', () => {
  const src = '<template><Card title="Recent Orders Overview"><Button label="Log in" /><a href="/x">Your account</a></Card></template><script>const t = \'<Button label="Log in" />\';</script ><style>.x{}</style>';
  const texts = textsOfMarkup(src);
  assert.deepEqual(texts.map((t) => [t.text, t.role]), [['Recent Orders Overview', 'text'], ['Log in', 'button'], ['Your account', 'button']], 'the words a component shows, never the script');
  const c = copyCheck(intent, texts);
  assert.ok(c.findings.length >= 3);
  assert.match(c.lines[0], /COPY {2}held to 6 rules of the content guidance \(Content, Dialog\): \d/);
  assert.ok(c.lines.some((l) => /not checked/.test(l)), 'what no check reads is said for whoever reviews the copy');
  assert.deepEqual(copyCheck({ entities: [intent.entities[2]] }, texts), { rules: [], unread: [], findings: [], notes: [], lines: [] }, 'with no content guidance it says nothing');
});

test('a line written in Portuguese gives the same rule an English one does, European and Brazilian', () => {
  const term = (avoid, use) => ({ kind: 'term', avoid, use });
  const cases = [
    ['Use "iniciar sessão", não "fazer login".', term(['fazer login'], 'iniciar sessão')],
    ['Use «guardar» em vez de «salvar».', term(['salvar'], 'guardar')],
    ['Diga "tela" e não "ecrã"', term(['ecrã'], 'tela')],
    ['Em vez de "submeter", escreva "enviar".', term(['submeter'], 'enviar')],
    ['Evite "clique aqui".', term(['clique aqui'], null)],
    ['Não use "ups"', term(['ups'], null)],
    ['Nunca escreva as palavras "simplesmente" e "por favor" nos erros.', term(['simplesmente', 'por favor'], null)],
    ['Não use "fazer login", use "entrar".', term(['fazer login'], 'entrar')],
    ['Os botões começam com um verbo.', { kind: 'verb' }],
    ['O texto dos botões é um verbo', { kind: 'verb' }],
    ['Os botões devem começar por um verbo no infinitivo.', { kind: 'verb' }],
    ['Os erros nunca culpam a pessoa.', { kind: 'blame' }],
    ['Nunca culpe o usuário.', { kind: 'blame' }],
    ['As mensagens de erro não devem culpar o utilizador.', { kind: 'blame' }],
    ['Use maiúscula apenas na primeira palavra.', { kind: 'case', case: 'sentence' }],
    ['Só a primeira letra leva maiúscula.', { kind: 'case', case: 'sentence' }],
    ['Use maiúsculas em todas as palavras dos títulos.', { kind: 'case', case: 'title' }],
  ];
  for (const [line, rule] of cases) {
    assert.deepEqual(ruleOf(line), rule, line);
    assert.deepEqual(ruleOf(line.normalize('NFD')), rule, `${line} (decomposed accents)`);
  }
});

test('a Portuguese line no check can hold stays unread, never guessed', () => {
  for (const line of ['Soa como um colega prestável.', 'Evite frases longas.', 'Use a voz ativa, não a passiva.', 'Não use maiúsculas em todas as palavras.', 'Os botões não começam com um verbo.', 'Evite "clique aqui" exceto em "ajuda".', 'Os erros explicam o que fazer.'])
    assert.equal(ruleOf(line), null, line);
});

test('pages about words are found by their Portuguese names', () => {
  for (const name of ['Voz e tom', 'Tom', 'Escrita', 'Conteúdo', 'Terminologia', 'Linguagem', 'Glossário', 'Microcopy'])
    assert.equal(contentGuidance({ entities: [{ name, rules: ['Não use "ups".'] }] }).rules.length, 1, name);
  assert.equal(contentGuidance({ entities: [{ name: 'Átomo', rules: ['Não use "ups".'] }] }).rules.length, 0);
  const section = { name: 'Diálogo', sections: [{ title: 'Escrita', text: 'Um aviso é curto. É proibido gritar. Não use "ups".' }] };
  assert.equal(contentGuidance({ entities: [section] }).rules.length, 1);
});

test('Portuguese copy is held to the rules: verb-first buttons, blame and case know its words', () => {
  const rules = contentGuidance({ entities: [{ name: 'Conteúdo', rules: ['Os botões começam com um verbo.', 'Os erros nunca culpam a pessoa.', 'Use maiúscula apenas na primeira palavra.'] }] }).rules;
  const found = (text, role = 'text') => copyFindings([{ text, component: 'X', role }], rules).map((f) => f.kind);
  for (const text of ['A sua conta', 'O meu perfil', 'Sim', 'Não']) assert.deepEqual(found(text, 'button'), ['verb'], text);
  for (const text of ['Abrir conta', 'Ações', 'Ativar avisos']) assert.deepEqual(found(text, 'button'), [], text);
  for (const text of ['Introduziu um email inválido', 'Esqueceu-se da palavra-passe', 'Não selecionou um ficheiro']) assert.deepEqual(found(text, 'error'), ['blame'], text);
  for (const text of ['O email precisa de um @', 'O pagamento falhou. Tente de novo.']) assert.deepEqual(found(text, 'error'), [], text);
  assert.deepEqual(found('Definições de Segurança'), ['case']);
  assert.deepEqual(found('Definições de segurança'), []);
});

test('a product\'s own name in its bar keeps its capitals', () => {
  const rules = [{ kind: 'case', case: 'sentence', text: 'Use sentence case.' }];
  const said = (component) => copyFindings([{ text: 'Acme Parcels', component, role: 'text' }], rules).length;
  assert.deepEqual([said('HeaderName'), said('Header'), said('PageHeader'), said('Card')], [0, 0, 1, 1]);
});

// What a page of one line makes of a text: the kinds of what the check finds.
const heldTo = (line, text, role = 'text', component = 'X') => copyFindings([{ text, component, role }], contentGuidance({ entities: [{ name: 'Writing', rules: [line] }] }).rules);
const word = (avoid, use = null) => ({ kind: 'term', avoid, use });

test('a line that says which word to avoid and which to use instead avoids the first and recommends the second', () => {
  for (const line of ["Avoid 'see', use 'view' instead", 'Avoid "see"; use "view".', 'Avoid "see" and say "view" instead.', 'Don\'t use "see", use "view".', 'Never write "see". Write "view" instead.', 'Avoid "see" (use "view").', 'Avoid "see" in favour of "view".', 'Instead of "see", use "view".', 'Avoid "see" - use view instead', 'Say "view", don\'t say "see".',
    'Evite "see", use "view".', 'Evite "see", use "view" em vez disso.', 'Não use "see"; diga "view".', 'Evite "see" e use "view".', 'Em vez de "see", use "view".'])
    assert.deepEqual(ruleOf(line), word(['see'], 'view'), line);
  assert.deepEqual(heldTo("Avoid 'see', use 'view' instead", 'View', 'button'), []);
  assert.match(heldTo("Avoid 'see', use 'view' instead", 'See orders', 'button')[0].message, /says "see", which Writing says to avoid: say "view"/);
});

test('the word a team recommends is never flagged, even when it holds the one to avoid', () => {
  const line = 'Use "email address", not "email".';
  assert.equal(heldTo(line, 'Your email address').length, 0);
  assert.equal(heldTo(line, 'Your email').length, 1);
  assert.equal(heldTo('Use "OK", not "Ok".', 'OK').length, 0, 'two spellings that differ in capitals alone');
  assert.equal(heldTo('Use "OK", not "Ok".', 'Ok').length, 1);
  assert.equal(ruleOf('Use "OK", not "OK".'), null);
});

test('straight and curly marks give the same rule, and find the same copy', () => {
  for (const [curly, straight, rule] of [
    ['Don’t use ‘click here’', "Don't use 'click here'", word(['click here'])],
    ['Don’t say “oops”.', 'Don\'t say "oops".', word(['oops'])],
    ['Use “can’t”, not “cannot”.', 'Use "can\'t", not "cannot".', word(['cannot'], "can't")],
    ['Avoid ‘can’t’ and ‘won’t’.', "Avoid 'can't' and 'won't'.", word(["can't", "won't"])],
    ['Errors don’t blame the person.', "Errors don't blame the person.", { kind: 'blame' }],
    ['Não use “ups”, use “erro”.', 'Não use "ups", use "erro".', word(['ups'], 'erro')],
    ['Evite ‘clique aqui’.', "Evite 'clique aqui'.", word(['clique aqui'])],
  ]) {
    assert.deepEqual(ruleOf(straight), rule, straight);
    assert.deepEqual(ruleOf(curly), rule, curly);
  }
  for (const line of ['Avoid “can’t”.', 'Avoid "can\'t".']) for (const text of ['You can’t do this', "You can't do this"]) assert.equal(heldTo(line, text).length, 1, `${line} ${text}`);
});

test('a rule about a mark finds the mark itself, never its name', () => {
  const mark = (marks, on = null, more = {}) => ({ kind: 'mark', marks, on, use: null, end: false, ...more });
  for (const [line, rule] of [
    ['No exclamation marks', mark(['exclamation'])],
    ['Avoid exclamation points.', mark(['exclamation'])],
    ['Don’t use emoji in the interface.', mark(['emoji'])],
    ['No emoji', mark(['emoji'])],
    ['Avoid exclamation marks and emojis.', mark(['exclamation', 'emoji'])],
    ['Avoid "!"', mark(['exclamation'])],
    ['Exclamation marks are never used.', mark(['exclamation'])],
    ['Use "and", not "&".', mark(['ampersand'], null, { use: 'and' })],
    ['Use "and" instead of an ampersand.', mark(['ampersand'], null, { use: 'and' })],
    ['Avoid ampersands, use "and" instead.', mark(['ampersand'], null, { use: 'and' })],
    ['Avoid the ampersand (&) in our copy!', mark(['ampersand'])],
    ['No full stop at the end of a button.', mark(['full stop'], ['button'], { end: true })],
    ['Buttons don’t end with a period.', mark(['full stop'], ['button'], { end: true })],
    ['Don\'t end button labels with a full stop.', mark(['full stop'], ['button'], { end: true })],
    ['No exclamation marks in error messages.', mark(['exclamation'], ['error'])],
    ['Sem pontos de exclamação.', mark(['exclamation'])],
    ['Não use pontos de exclamação nem emojis.', mark(['exclamation', 'emoji'])],
    ['Evite emojis na interface.', mark(['emoji'])],
    ['Use "e" em vez de "&".', mark(['ampersand'], null, { use: 'e' })],
    ['Os botões não levam ponto final.', mark(['full stop'], ['button'])],
    ['Não use ponto final no fim dos botões.', mark(['full stop'], ['button'], { end: true })],
    ['Não termine os botões com ponto final.', mark(['full stop'], ['button'], { end: true })],
  ]) assert.deepEqual(ruleOf(line), rule, line);

  const found = (line, text, role, component) => heldTo(line, text, role, component).length;
  assert.equal(found('No exclamation marks', 'Saved!'), 1);
  assert.equal(found('No exclamation marks', 'Exclamation marks'), 0, 'its name in the copy is only a name');
  assert.match(heldTo('No exclamation marks', 'Saved!')[0].message, /"Saved!" has an exclamation mark, which Writing rules out/);
  for (const text of ['Saved 🎉', 'Hi 👋🏽', 'Olá 🇵🇹', 'I ❤️ it']) assert.equal(found('No emoji', text), 1, text);
  for (const text of ['Emoji', '© Acme™ 2026', 'Step 1 → 2', '#1 of 3*']) assert.equal(found('No emoji', text), 0, text);
  assert.equal(found('Use "and", not "&".', 'Terms & conditions'), 1);
  assert.equal(found('No full stop at the end of a button.', 'Save.', 'button', 'Button'), 1);
  for (const [text, role, component] of [['Save', 'button', 'Button'], ['Loading...', 'button', 'Button'], ['We saved it.', 'text', 'Text'], ['Read more.', 'button', 'a']]) assert.equal(found('No full stop at the end of a button.', text, role, component), 0, text);
  assert.equal(found('No exclamation marks in error messages.', 'Welcome!'), 0);
  assert.equal(found('No exclamation marks in error messages.', 'It failed!', 'error'), 1);
});

test('the marks of a page of code are the ones a person sees, never those its markup is written with', () => {
  const texts = textsOfMarkup('<Card title="Terms &amp; conditions" /><button>Log&nbsp;in</button><button>Don&#39;t save</button><p title="&amp;nbsp;"></p>');
  assert.deepEqual(texts.map((t) => t.text), ['Terms & conditions', '&nbsp;', 'Log\u00a0in', "Don't save"]);
  const { rules } = contentGuidance({ entities: [{ name: 'Writing', rules: ['Avoid ampersands.', 'Avoid "log in".'] }] });
  assert.deepEqual(copyFindings(texts.filter((t) => t.text !== '&nbsp;'), rules).map((f) => [f.kind, f.text]), [['mark', 'Terms & conditions'], ['term', 'Log\u00a0in']]);
});

test('a kind of writing, a condition or part of a long sentence is not a word to look for', () => {
  for (const line of ['Avoid jargon', 'Avoid the passive voice.', 'Don\'t use slang', 'Never write long sentences', 'Use the active voice, not the passive.', 'Use numerals, not words.',
    'Avoid "please" unless you ask for something hard.', 'Don\'t use "log in" when you mean "sign up".', 'Avoid "login" as a verb.', 'Use "set up" for the verb, not "setup".',
    'Avoid "see" where "view" is clearer.', 'Avoid multiple exclamation marks.', 'Use exclamation marks sparingly.', 'Avoid exclamation marks unless it is a celebration.', 'No full stops in headings.', 'Avoid semicolons and long lists.', 'Avoid the ampersand (&) in headings.', 'No emoji (they distract) in headings.', 'Use sign in, not log in.', 'Buttons never start with a verb.',
    'Evite jargão.', 'Não use a voz passiva.', 'Evite "por favor" a não ser que peça algo difícil.', 'Não use "entrar" quando quer dizer "registar".', 'Evite vários pontos de exclamação.', 'Sem ponto final nos títulos.'])
    assert.equal(ruleOf(line), null, line);
  for (const [line, rule] of [
    ['Avoid filler words such as "just" and "simply".', word(['just', 'simply'])],
    ['Use “sign in” (not “log in”).', word(['log in'], 'sign in')],
    ['Use “sign in,” not “log in.”', word(['log in'], 'sign in')],
    ['Avoid "click here", "read more", etc.', word(['click here', 'read more'])],
    ['Avoid the words "just", "simply", and "easy".', word(['just', 'simply', 'easy'])],
    ['Avoid using "click here", because it says nothing on its own.', word(['click here'])],
    ['Avoid "click here": screen readers list links alone.', word(['click here'])],
    ['Never use "please" in errors.', word(['please'])],
    ['Evite palavras como "simplesmente".', word(['simplesmente'])],
    ['Evite "clique aqui", porque não diz nada.', word(['clique aqui'])],
  ]) assert.deepEqual(ruleOf(line), rule, line);
});

test('a line no check holds is said to be not checked, never counted as held', () => {
  const page = (...rules) => ({ entities: [{ name: 'Writing', rules }] });
  const some = copyCheck(page('Avoid "oops".', 'Avoid jargon'), [{ text: 'Jargon', component: 'Text', role: 'text' }]);
  assert.match(some.lines[0], /held to 1 rule of/);
  assert.ok(some.lines.some((l) => /1 line of it is not checked.*"Avoid jargon"/.test(l)), some.lines.join('\n'));
  const none = copyCheck(page('Avoid jargon', 'Sound like a colleague'), []);
  assert.deepEqual(none.findings, []);
  assert.match(none.lines[0], /COPY {2}not checked: none of the 2 lines of the content guidance \(Writing\)/);
  const even = contentGuidance(page('Use sentence case for labels.', 'Use title case for names.'));
  assert.deepEqual([even.rules.length, even.unread.length], [0, 2], 'two cases that cancel each other are not held, and said so');
});
