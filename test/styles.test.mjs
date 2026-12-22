// Guards for the theming rules of the stylesheets (issue #16, K8).
//
// `tools/check-styles.mjs` is the checker. These tests prove that it fails on
// each violation and that the stylesheets of the library pass.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { after, describe, it } from 'node:test';

import {
  FOREIGN_CLASSES,
  FOREIGN_SELECTORS,
  checkStylesheet,
  extractVars,
  findStylesheets,
  foreignSelectorsOf,
  loadTheme,
  rawColours,
  themeForm,
  validateWithUpstream
} from '../tools/check-styles.mjs';

import { ROOT, STYLESHEETS, pkg } from './helpers.mjs';

const TOOL = resolve(ROOT, 'tools/check-styles.mjs');

const theme = loadTheme();

const directory = mkdtempSync(join(tmpdir(), 'bpd-styles-test-'));

after(() => rmSync(directory, { recursive: true, force: true }));

const messagesOf = (css) => checkStylesheet(css, { tokens: theme.tokens }).problems.map((problem) => problem.message);

function run(...args) {
  return spawnSync(process.execPath, [ TOOL, ...args ], { cwd: ROOT, encoding: 'utf8' });
}

function write(name, css) {
  const file = join(directory, name);

  writeFileSync(file, css);

  return file;
}

const GOOD = `
/* A comment may name red and #fff. */
.bpd-a {
  color: var(--bio-text, hsl(225, 10%, 15%));
  fill: var(--bio-danger-marker, var(--bio-danger, hsl(360, 100%, 45%)));
  box-shadow: 0 2px 6px var(--bio-shadow, hsla(0, 0%, 0%, 30%));
  border-radius: var(--bio-radius-lg, 4px);
  background: none;
  stroke: currentColor;
}

.bpd-a *,
button.bpd-b:hover .bpd-c[aria-pressed="true"] {
  outline: 2px solid var(--bio-focus, hsl(205, 100%, 40%));
}

@keyframes bpd-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@media (prefers-reduced-motion: no-preference) {
  .bpd-a { animation: bpd-in 160ms ease-out; }
}

@media (forced-colors: active) {
  .bpd-a { fill: CanvasText; }
}
`;

describe('style check', () => {

  describe('the stylesheets of the library', () => {
    const files = findStylesheets();

    it('finds every exported stylesheet', () => {
      const found = files.map((file) => `./${relative(ROOT, file)}`).sort();
      const exported = STYLESHEETS.map((key) => pkg.exports[key]).sort();

      assert.equal(found.length, 4);
      assert.deepEqual(found, exported);
    });

    for (const file of files) {
      const name = relative(ROOT, file);

      it(`${name} follows the rules`, () => {
        const { problems, uses } = checkStylesheet(readFileSync(file, 'utf8'), {
          file: name,
          tokens: theme.tokens,
          foreignSelectors: foreignSelectorsOf(file)
        });

        assert.deepEqual(problems, []);
        assert.ok(uses.length >= 5, 'the stylesheet reads theme tokens');
      });
    }

    it('have fallbacks that the upstream tool bpmn-io-theme-validate accepts', () => {
      const uses = files.flatMap((file) => checkStylesheet(readFileSync(file, 'utf8')).uses);

      const result = validateWithUpstream(uses);

      assert.equal(result.ok, true, result.output);
      assert.match(result.output, /match @bpmn-io\/theme/);
    });

    it('are checked against @bpmn-io/theme 0.3.0', () => {
      assert.equal(theme.version, '0.3.0');
      assert.equal(pkg.devDependencies['@bpmn-io/theme'], '0.3.0');
      assert.equal(pkg.peerDependencies['@bpmn-io/theme'], undefined);
      assert.equal(theme.tokens.get('--bio-warning-marker'), 'hsl(28, 100%, 45%)');
    });

    it('name no foreign class besides the documented ones', () => {
      assert.deepEqual(Object.keys(FOREIGN_CLASSES), [
        'djs-overlay',
        'djs-overlay-container',
        'djs-container',
        'djs-context-pad',
        'djs-direct-editing-parent'
      ]);
    });
  });

  // The panel gives its messages no class of this library. So one stylesheet
  // may name the classes of the panel. See ADR-0009 and the issues #73 and #85.
  describe('the exception for the properties panel', () => {
    const STYLESHEET = 'src/properties-panel/properties-panel.css';

    const css = readFileSync(resolve(ROOT, STYLESHEET), 'utf8');
    const selectors = FOREIGN_SELECTORS[STYLESHEET];

    const check = (text, foreignSelectors) => (
      checkStylesheet(text, { tokens: theme.tokens, foreignSelectors }).problems.map((problem) => problem.message)
    );

    it('belongs to one stylesheet', () => {
      assert.deepEqual(Object.keys(FOREIGN_SELECTORS), [ STYLESHEET ]);

      for (const file of findStylesheets()) {
        assert.deepEqual(foreignSelectorsOf(file), relative(ROOT, file) === STYLESHEET ? selectors : []);
      }
    });

    it('names a message inside an entry in every selector', () => {
      assert.equal(selectors.length, 15);
      assert.equal(new Set(selectors).size, 15);

      for (const selector of selectors) {
        assert.match(selector, /^\.bio-properties-panel-(checkbox-)?entry \.bio-properties-panel-(error|warning|info)\b/);
      }
    });

    it('is needed: the same text fails without the list', () => {
      const messages = check(css, []);

      for (const selector of selectors) {
        assert.ok(messages.some((message) => message.startsWith(`the selector "${selector}" is global.`)), selector);
      }
    });

    it('rejects a selector that is not on the list', () => {
      for (const selector of [
        '.bio-properties-panel-error::before',
        '.bio-properties-panel-entry .bio-properties-panel-error',
        '.bio-properties-panel-entry .bio-properties-panel-input'
      ]) {
        const messages = check(`${css}\n${selector} { margin: 0; }`, selectors);

        assert.ok(messages.some((message) => message.startsWith(`the selector "${selector}" is global.`)), selector);
      }
    });

    it('rejects an entry of the list that no rule uses', () => {
      assert.deepEqual(check(css, [ ...selectors, '.bio-properties-panel-unused' ]), [
        'no rule uses the listed exception ".bio-properties-panel-unused". Remove it from FOREIGN_SELECTORS.'
      ]);
    });

    it('keeps the other rules for the listed selectors', () => {
      const messages = check(`${css}\n${selectors[0]} { color: red; transition: color 1s; }`, selectors);

      assert.equal(messages.length, 2);
      assert.match(messages.join('\n'), /raw colour "red"/);
      assert.match(messages.join('\n'), /"transition" must sit inside/);
    });

    it('does not cover a copy of the file', () => {
      const result = run(write('properties-panel.css', css));

      assert.equal(result.status, 1);
      assert.match(result.stderr, /is global/);
    });
  });

  describe('rules', () => {

    it('accepts a conformant stylesheet', () => {
      assert.deepEqual(messagesOf(GOOD), []);
    });

    for (const [ title, css, expected ] of [
      [ 'a colour name', '.bpd-a { color: red; }', /raw colour "red"/ ],
      [ 'a hex colour', '.bpd-a { background: #fff; }', /raw colour "#fff"/ ],
      [ 'a colour function', '.bpd-a { border: 1px solid hsl(0, 0%, 50%); }', /raw colour "hsl\(\)"/ ],
      [ 'a colour function next to a token', '.bpd-a { box-shadow: 0 0 1px rgba(0, 0, 0, 0.5), 0 0 2px var(--bio-shadow, hsla(0, 0%, 0%, 30%)); }', /raw colour "rgba\(\)"/ ],
      [ 'a gradient', '.bpd-a { background: linear-gradient(to right, var(--bio-text, hsl(225, 10%, 15%)), white); }', /raw colour/ ],
      [ 'a system colour outside forced colours', '.bpd-a { color: Highlight; }', /raw colour "Highlight"/ ],
      [ 'a colour name inside forced colours', '@media (forced-colors: active) { .bpd-a { color: white; } }', /raw colour "white"/ ],
      [ 'a raw colour in keyframes', '@keyframes bpd-x { to { color: black; } }', /raw colour "black"/ ],
      [ 'a token without a fallback', '.bpd-a { color: var(--bio-text); }', /has no fallback/ ],
      [ 'a fallback that differs from the theme', '.bpd-a { color: var(--bio-text, hsl(225, 10%, 16%)); }', /drifted from the theme/ ],
      [ 'a token that the theme does not define', '.bpd-a { color: var(--bio-nope, hsl(0, 0%, 0%)); }', /not a token of @bpmn-io\/theme/ ],
      [ 'a foreign custom property', '.bpd-a { color: var(--my-colour, hsl(0, 0%, 0%)); }', /neither a --bio-\* token/ ],
      [ 'a declared theme token', '.bpd-a { --bio-text: var(--bio-text-subtle, hsl(225, 10%, 35%)); }', /declares "--bio-text"/ ],
      [ 'a type selector', 'button { margin: 0; }', /"button" is global/ ],
      [ 'the universal selector', '* { box-sizing: border-box; }', /"\*" is global/ ],
      [ ':root', ':root { margin: 0; }', /":root" is global/ ],
      [ 'an attribute selector alone', '[hidden] { display: none; }', /is global/ ],
      [ 'one global selector in a list', '.bpd-a, body { margin: 0; }', /"body" is global/ ],
      [ 'a class without the prefix', '.list { margin: 0; }', /is global/ ],
      [ 'a foreign class next to an own class', '.bio-properties-panel .bpd-a { margin: 0; }', /".bio-properties-panel" .* lacks the prefix/ ],
      [ 'a foreign class inside :not()', '.bpd-a:not(.open) { margin: 0; }', /".open" .* lacks the prefix/ ],
      [ 'an own class only inside :not()', 'div:not(.bpd-a) { margin: 0; }', /"div:not\(\.bpd-a\)" is global/ ],
      [ 'an own class only inside :has()', 'body:has(.bpd-a) p { margin: 0; }', /is global/ ],
      [ 'a global alternative inside :is()', ':is(.bpd-a, div) { margin: 0; }', /is global/ ],
      [ 'a global alternative inside :where()', ':where(div, .bpd-a) span { margin: 0; }', /is global/ ],
      [ 'a foreign sibling', '.bpd-a ~ div { margin: 0; }', /styles the sibling "div" outside the library/ ],
      [ 'a foreign adjacent sibling', '.bpd-a + * { margin: 0; }', /styles the sibling "\*" outside the library/ ],
      [ 'a text in generated content', '.bpd-a::before { content: "Error"; }', /"content" holds the text "Error"/ ],
      [ 'an ID', '#bpd-a.bpd-a { margin: 0; }', /uses an ID/ ],
      [ 'the theme parent class', '.bio-theme-parent { margin: 0; }', /is global/ ],
      [ '@import', '@import url("other.css");', /@import acts on the whole page/ ],
      [ '@font-face', '@font-face { font-family: x; }', /@font-face acts on the whole page/ ],
      [ 'keyframes without the prefix', '@keyframes spin { to { opacity: 1; } }', /keyframes "spin" need the prefix/ ],
      [ 'a transition outside the motion query', '.bpd-a { transition: opacity 1s; }', /"transition" must sit inside/ ],
      [ 'an animation outside the motion query', '.bpd-a { animation-name: bpd-x; }', /"animation-name" must sit inside/ ],
      [ 'a nested rule', '.bpd-a { .bpd-b { margin: 0; } }', /nested rules are not supported/ ]
    ]) {

      it(`rejects ${title}`, () => {
        const messages = messagesOf(css);

        assert.ok(messages.some((message) => expected.test(message)), `got: ${JSON.stringify(messages)}`);
      });
    }

    it('accepts a documented foreign class only next to an own class', () => {
      assert.deepEqual(messagesOf('.djs-overlay:has(> .bpd-marker--open) { z-index: 10; }'), []);
      assert.match(messagesOf('.djs-overlay { z-index: 10; }').join('\n'), /is global/);
      assert.deepEqual(messagesOf('.djs-overlay-container:has(.bpd-marker--open) { z-index: 1; }'), []);
      assert.match(messagesOf('.djs-overlay-container { z-index: 1; }').join('\n'), /is global/);
      assert.deepEqual(messagesOf('.djs-container:has(.bpd-marker--open) .djs-context-pad { z-index: 1; }'), []);
      assert.match(messagesOf('.djs-container .djs-context-pad { z-index: 1; }').join('\n'), /is global/);
    });

    it('accepts own classes in pseudo-functions and next to sibling combinators', () => {
      assert.deepEqual(messagesOf('.bpd-a:not(.bpd-b) { margin: 0; }'), []);
      assert.deepEqual(messagesOf(':is(.bpd-a, .bpd-b) span { margin: 0; }'), []);
      assert.deepEqual(messagesOf('.bpd-a:has(> button) { margin: 0; }'), []);
      assert.deepEqual(messagesOf('.bpd-a + .bpd-b, .bpd-a ~ button.bpd-c { margin: 0; }'), []);
    });

    it('accepts generated content without a text', () => {
      assert.deepEqual(messagesOf('.bpd-a::before { content: ""; } .bpd-b::after { content: "\\2022"; }'), []);
    });

    it('reports the line of a problem', () => {
      const { problems } = checkStylesheet('.bpd-a {\n  margin: 0;\n  /* red */\n  color: red;\n}\n', { file: 'x.css' });

      assert.deepEqual(problems.map(({ file, line }) => ({ file, line })), [ { file: 'x.css', line: 4 } ]);
    });

    it('ignores comments, urls and strings', () => {
      assert.deepEqual(messagesOf('/* red #fff */ .bpd-a { background: url(red.png); font-family: "red"; }'), []);
    });

    it('splits a value into var() calls and the rest', () => {
      const { rest, vars } = extractVars('1px solid var(--bio-a, var(--bio-b, hsl(0, 0%, 0%))) red');

      assert.deepEqual(vars.map(({ name, fallback }) => ({ name, fallback })), [
        { name: '--bio-a', fallback: 'var(--bio-b, hsl(0, 0%, 0%))' }
      ]);
      assert.deepEqual(rawColours(rest), [ 'red' ]);
      assert.equal(themeForm('var(--bio-b, hsl(0, 0%, 0%))'), 'var(--bio-b)');
    });
  });

  describe('command line', () => {

    it('exits with 0 for the stylesheets of the library', () => {
      const result = run();

      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /4 stylesheet\(s\) OK\. \d+ tokens match @bpmn-io\/theme 0\.3\.0\./);
    });

    it('exits with 1 for a raw colour and names file and line', () => {
      const file = write('raw.css', '.bpd-a {\n  color: #ff0000;\n}\n');
      const result = run(file);

      assert.equal(result.status, 1);
      assert.match(result.stderr, /raw\.css:2 {2}raw colour "#ff0000"/);
    });

    it('exits with 1 for a selector without the prefix', () => {
      const result = run(write('global.css', '.notice { margin: 0; }\n'));

      assert.equal(result.status, 1);
      assert.match(result.stderr, /global\.css:1 {2}the selector "\.notice" is global/);
    });

    it('exits with 1 for a missing file', () => {
      assert.equal(run(join(directory, 'missing.css')).status, 1);
    });

    it('is a step of npm run verify', () => {
      assert.equal(pkg.scripts.styles, 'node tools/check-styles.mjs');
      assert.match(pkg.scripts.verify, /npm run styles/);
    });
  });
});
