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
  assert.ok(c.lines.some((l) => /no check reads/.test(l)), 'what no check reads is said for whoever reviews the copy');
  assert.deepEqual(copyCheck({ entities: [intent.entities[2]] }, texts), { rules: [], unread: [], findings: [], lines: [] }, 'with no content guidance it says nothing');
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
