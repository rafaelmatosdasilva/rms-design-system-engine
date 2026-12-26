// One person who signs with several names in git is one author on the page: by their email, never by names that look alike.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tempDir } from './helpers.mjs';
import { aliasesFrom, namedOnce, sameNames } from '../lib/same-person.mjs';

const by = (name, email, n = 1, mapped = name) => Array.from({ length: n }, () => ({ name, mapped, email }));

test('names that share an email are the one signed with most, and names that only look alike are left apart', () => {
  assert.deepEqual(aliasesFrom([...by('Quokka da Wombat', 'q@users.noreply.github.com', 3), ...by('qwombat', 'Q@users.noreply.github.com'), ...by('Q Wombat', 'other@users.noreply.github.com', 5)]), { qwombat: 'Quokka da Wombat' });
  assert.deepEqual(aliasesFrom([...by('qwombat', 'q@users.noreply.github.com'), ...by('Quokka Wombat', 'q@users.noreply.github.com')]), { qwombat: 'Quokka Wombat' }, 'as many of each: the full name');
});

test('an address many share joins nobody, nor does a name two people use', () => {
  for (const email of ['noreply@github.com', 'root@localhost', 'build@users.noreply.github.com', 'someone']) assert.deepEqual(aliasesFrom([...by('Quokka', email, 2), ...by('Wombat', email)]), {}, email);
  assert.deepEqual(aliasesFrom([...by('Quokka', 'q@users.noreply.github.com', 2), ...by('dev', 'q@users.noreply.github.com'), ...by('dev', 'w@users.noreply.github.com')]), {});
  assert.deepEqual(aliasesFrom([...by('Quokka', '12+quokka@users.noreply.github.com', 2), ...by('quokka', '12+quokka@users.noreply.github.com')]), { quokka: 'Quokka' }, 'an account\'s own private address is one person\'s');
});

test('git says it, its .mailmap has the last word, and every author on the page takes the one name', () => {
  const dir = tempDir('same-person-');
  const git = (who, email, ...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: who, GIT_COMMITTER_NAME: who, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_EMAIL: email } });
  git('x', 'x@users.noreply.github.com', 'init', '-q');
  const commit = (who, email) => git(who, email, 'commit', '-q', '--allow-empty', '-m', 'one');
  commit('Quokka Wombat', 'q@users.noreply.github.com'); commit('Quokka Wombat', 'q@users.noreply.github.com'); commit('quokka', 'q@users.noreply.github.com'); commit('Q. W.', 'home@users.noreply.github.com');
  assert.deepEqual(sameNames([dir]), { quokka: 'Quokka Wombat' });
  writeFileSync(join(dir, '.mailmap'), 'Quokka Wombat <q@users.noreply.github.com> <home@users.noreply.github.com>\n');
  const aliases = sameNames([dir]);
  assert.deepEqual(aliases, { quokka: 'Quokka Wombat', 'Q. W.': 'Quokka Wombat' });
  const view = namedOnce({ a: [{ by: 'Done by quokka · pushed by Q. W.', what: 'quokka' }, { by: 'Done by QA, quokka, Q. W.' }], editors: ['quokka', 'Q. W.'] }, aliases);
  const one = 'Quokka Wombat';
  assert.deepEqual(view, { a: [{ by: `Done by ${one}`, what: 'quokka' }, { by: `Done by QA, ${one}` }], editors: ['Quokka Wombat'] });
  assert.doesNotMatch(JSON.stringify(aliases), /@/, 'no address leaves the build');
});
