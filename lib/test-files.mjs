// test-files.mjs - whether a file is a test, or a story: the one answer every module that lists components or reads
// their code asks for. A test draws broken markup on purpose and names the component it tries, so read as code it is a
// component nobody ships, and a finding nobody has to fix.
//
//   isTestFolder(name)                            a folder that holds tests (__tests__, __mocks__, tests, e2e…)
//   isTestFile(path, { root, text, folders })     a test by its name (Card.test.tsx, card.spec.ts, Card-test.tsx,
//                                                 card_test.ts) or by a folder it sits in
//   isStoryFile(path, { root, text })             a story by its name (Card.stories.tsx, Card.story.vue, Card-story.js)
//                                                 or what one is made with (stories/card-wrapper.ts, beside a story)
//
// A name can also be a component's own (speed-test.ts is an element called speed-test, SpeedTest.tsx a component,
// success-story.tsx a card). Such a file is a test or a story only when what it holds says so: its text when the caller
// has it, else read from the disk where the path leads to a file. Never by the name alone, so no component is dropped.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { slashed } from './shown-path.mjs';

// Folders named by a test runner, never by a product.
const RUNNER_FOLDER = /^__(?:tests?|mocks|snapshots|fixtures)__$/;
const TEST_FOLDER = /^(?:tests?|spec|e2e|cypress)$/;
export const isTestFolder = (name) => RUNNER_FOLDER.test(String(name)) || TEST_FOLDER.test(String(name));

const SCRIPT = /\.[cm]?[jt]sx?$/i;
const DOTTED_TEST = /.\.(?:tests?|specs?|test-d|cy|e2e)\./i;
const DOTTED_STORY = /.\.(?:stories|story)\./i;
// Named after a component (Card-test.tsx): its capital says the rest of the name is the component's.
const NAMED_TEST = /^[A-Z][A-Za-z0-9]*[-_](?:tests?|spec)\.[^.]+$/;
const NAMED_STORY = /^[A-Z][A-Za-z0-9]*[-_](?:stories|story)\.[^.]+$/;
const MAYBE_TEST = /(?:^|[-_.])(?:[Tt]ests?|[Ss]pecs?)\.[^.]+$|[a-z0-9](?:Tests?|Specs?)\.[^.]+$|^(?:test|spec)[-_]/;
const MAYBE_STORY = /(?:^|[-_])(?:[Ss]tories|[Ss]tory)\.[^.]+$|[a-z0-9](?:Stories|Story)\.[^.]+$/;

// What only a test holds: a case with its name (it('opens', …)), or a test tool brought in.
const TEST_CODE = /(?<![\w$.])(?:describe|it|test|suite)(?:\.\w+)*\s*\(\s*['"`]|(?:\bfrom\s*|\bimport\s*|\brequire\(\s*)['"](?:vitest|node:test|jest|@jest\/|mocha|chai|enzyme|@testing-library\/|@open-wc\/testing|@web\/test-runner|@playwright\/|playwright\/test|cypress|@vue\/test-utils|@angular\/(?:core|platform-browser-dynamic)\/testing|react-test-renderer)/;
const STORY_CODE = /['"]@storybook\/|(?<![\w$.])storiesOf\(/;

const textOf = (path, { root = null, text = null }) => {
  if (text != null) return String(text);
  if (!root && !isAbsolute(path)) return '';
  try { return readFileSync(root ? resolve(root, path) : path, 'utf8'); } catch { return ''; }
};

// root: where the project starts, so a folder above it (a project kept in ~/tests) says nothing about its files. A full
// path with no root is held to the folders only a test runner names. folders: false leaves the folders out, where one
// named tests may be the product's own (a route, a package's entry).
export function isTestFile(path, { root = null, text = null, folders = true } = {}) {
  const p = String(path ?? ''), rel = slashed(root && isAbsolute(p) ? relative(root, p) : p);
  const parts = rel.split('/'), name = parts.pop();
  if (parts.some((d) => (folders && !isAbsolute(rel) ? isTestFolder(d) : RUNNER_FOLDER.test(d)))) return true;
  if (DOTTED_TEST.test(name)) return true;
  if (!SCRIPT.test(name)) return false;
  return NAMED_TEST.test(name) || (MAYBE_TEST.test(name) && TEST_CODE.test(textOf(p, { root, text })));
}

// What a story is made with (stories/tile-wrapper.ts): a folder named after stories, with stories in it or beside it. One
// that has none is the product's own (an app with a stories screen).
const helpsStory = (p, root) => {
  const dir = dirname(p); if (!/^(?:stories|__stories__)$/i.test(slashed(dir).split('/').pop())) return false;
  const at = root ? resolve(root, dir) : dir; if (!isAbsolute(at)) return false;
  return [at, dirname(at)].some((d) => { try { return readdirSync(d).some((f) => DOTTED_STORY.test(f)); } catch { return false; } });
};

export function isStoryFile(path, { root = null, text = null } = {}) {
  const p = String(path ?? ''), name = slashed(p).split('/').pop();
  if (DOTTED_STORY.test(name) || helpsStory(p, root)) return true;
  if (!SCRIPT.test(name)) return false;
  return NAMED_STORY.test(name) || (MAYBE_STORY.test(name) && STORY_CODE.test(textOf(p, { root, text })));
}
