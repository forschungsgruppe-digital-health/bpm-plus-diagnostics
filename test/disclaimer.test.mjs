// Guards the notice at the top of the README. The maintainer asked for it on
// 2026-12-22. Remove it only when the maintainer lifts it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

test('the README opens with the notice that the extension is not for production use', () => {
  const intro = readme.split(/^## /m)[0];
  const notice = intro.match(/^> \[!WARNING\]\n(?:^>.*\n)+/m)?.[0].replace(/\n> ?/g, ' ') ?? '';

  assert.match(notice, /Not for production use/);
  assert.match(notice, /vibe coding, not augmented coding/);
  assert.match(notice, /working basis and as an internal test/);
  assert.ok(intro.indexOf('[!WARNING]') < intro.indexOf('**Status:'), 'the notice stands before the status block');
});
