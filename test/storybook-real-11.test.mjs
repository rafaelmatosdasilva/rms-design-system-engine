// A team's own Storybook built with Storybook 11, as the pages the browser checks run on. The tests are
// test/storybook-real-suite.mjs's, one file per major so that no file takes longer than a sixth of the suite (13 December 2026).
import { describe } from 'node:test';
import { storybookReal } from './storybook-real-suite.mjs';

describe('Storybook 11', storybookReal('Storybook 11'));
