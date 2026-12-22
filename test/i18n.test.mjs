// Guards for the translation of every user-facing text (issue #16).
//
// - The ESLint rule `bpd/translated-text` fails on a text that bypasses
//   `translate`.
// - The German example covers every key of the catalogue.
//
// The rendered displays are covered in test/unit/i18n.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';

import { ESLint, Linter } from 'eslint';

import de from '../examples/i18n/de.js';

import plugin from '../tools/eslint/translated-text.mjs';

import {
  KEYS,
  KEYS_BY_SUBPATH,
  PLURAL_PAIRS,
  checkTranslation,
  placeholdersOf
} from '../tools/i18n-catalogue.mjs';

import { ROOT, SUBPATHS, pkg } from './helpers.mjs';

const TOOL = resolve(ROOT, 'tools/check-i18n.mjs');

// Every text catalogue under `src`, with the subpath exports that use it.
const TEXT_MODULES = {
  'bpmnlint/texts.js': [ './bpmnlint' ],
  'canvas/texts.js': [ './canvas' ],
  'findings-list/texts.js': [ './findings-list' ],
  'host/translate.js': [ './host' ],
  'import/texts.js': [ './import' ],
  'lint/texts.js': [ './bpmnlint', './dmnlint' ],
  'properties-panel/texts.js': [ './properties-panel' ],
  'shared/severity-texts.js': [ './canvas', './findings-list' ]
};

const directory = mkdtempSync(join(tmpdir(), 'bpd-i18n-test-'));

after(() => rmSync(directory, { recursive: true, force: true }));

const linter = new Linter();

/**
 * Lint a snippet with the rule alone.
 *
 * @return {string[]} the message ids
 */
function lint(code) {
  const messages = linter.verify(code, {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    plugins: { bpd: plugin },
    rules: { 'bpd/translated-text': 'error' }
  });

  for (const message of messages) {
    assert.equal(message.ruleId, 'bpd/translated-text', message.message);
  }

  return messages.map((message) => message.messageId);
}

function run(...args) {
  return spawnSync(process.execPath, [ TOOL, ...args ], { cwd: ROOT, encoding: 'utf8' });
}

function writeTranslation(name, translation) {
  const file = join(directory, name);

  writeFileSync(file, `export default ${JSON.stringify(translation, null, 2)};\n`);

  return file;
}

describe('i18n', () => {

  describe('lint rule bpd/translated-text', () => {

    for (const [ title, code ] of [
      [ 'a text assigned to textContent', 'node.textContent = "No findings";' ],
      [ 'a text assigned to title', 'button.title = "Show or hide the markers";' ],
      [ 'a template literal with text', 'node.textContent = `${count} errors`;' ],
      [ 'a concatenated text', 'node.textContent = count + " errors";' ],
      [ 'a text in one branch', 'node.textContent = empty ? "No findings" : translate(TEXTS.COUNT);' ],
      [ 'a fallback text', 'node.textContent = text || "Unknown";' ],
      [ 'a text as aria-label', 'node.setAttribute("aria-label", "Close");' ],
      [ 'a text as title attribute', 'node.setAttribute("title", "Close");' ],
      [ 'a text for createElement()', 'createElement(document, "span", "bpd-x", "Findings");' ],
      [ 'a text for create()', 'create("span", "bpd-x", "Findings");' ],
      [ 'a text for setText()', 'setText(status, "No findings");' ],
      [ 'a text for append()', 'node.append("Source: ", child);' ],
      [ 'a text for createTextNode()', 'document.createTextNode("Findings");' ],
      [ 'a message of a finding', 'const finding = { key: "a", message: "Import failed" };' ],
      [ 'a message that is assigned later', 'finding.message = "Import failed";' ],
      [ 'a detail of a finding', 'const finding = { detail: `element: ${id}` };' ],
      [ 'a label of an action', 'const action = { label: "Show details", onClick };' ]
    ]) {

      it(`reports ${title}`, () => {
        assert.deepEqual(lint(code), [ 'untranslated' ]);
      });
    }

    for (const [ title, code ] of [
      [ 'a text literal for translate()', 'node.textContent = translate("No findings");' ],
      [ 'a text literal for this._translate()', 'const text = this._translate("Issue without a message");' ],
      [ 'a text literal for options.translate()', 'const text = options.translate(`${count} errors`, { count });' ]
    ]) {

      it(`reports ${title}, because the catalogue would miss it`, () => {
        assert.deepEqual(lint(code), [ 'catalogue' ]);
      });
    }

    for (const [ title, code ] of [
      [ 'a template of the catalogue', 'node.textContent = translate(TEXTS.TITLE);' ],
      [ 'a text of a finding', 'node.textContent = finding.message;' ],
      [ 'punctuation around a translated text', 'node.textContent = `${severityName(severity, translate)}: `;' ],
      [ 'a translated attribute', 'node.setAttribute("aria-label", translate(HOST_TEXTS.CLOSE));' ],
      [ 'an attribute that is no text', 'node.setAttribute("role", "status"); node.setAttribute("aria-pressed", "true");' ],
      [ 'a class name for a helper', 'createElement(document, "span", "bpd-marker__text");' ],
      [ 'a translated message', 'const finding = { key: "import:error", source: "import", message: translate(IMPORT_TEXTS.FAILED) };' ],
      [ 'a property that is no text', 'node.className = "bpd-marker"; node.type = "button"; node.id = "bpd-list-1";' ],
      [ 'a developer error', 'throw new TypeError("\\"container\\" must be an element.");' ],
      [ 'a catalogue', 'export const TEXTS = Object.freeze({ TITLE: "Findings" });' ],
      [ 'a dynamic key', 'const text = translate(summary);' ]
    ]) {

      it(`accepts ${title}`, () => {
        assert.deepEqual(lint(code), []);
      });
    }

    it('is an error for every source file in the ESLint config', async () => {
      const eslint = new ESLint({ cwd: ROOT });

      for (const directory of readdirSync(resolve(ROOT, 'src'))) {
        const config = await eslint.calculateConfigForFile(resolve(ROOT, 'src', directory, 'index.js'));

        assert.deepEqual(config.rules['bpd/translated-text'].slice(0, 1), [ 2 ], directory);
      }
    });

    it('fails npm run lint for a text that bypasses translate in src', async () => {
      const eslint = new ESLint({ cwd: ROOT });

      const [ result ] = await eslint.lintText(
        'export function render(node) {\n  node.textContent = \'No findings\';\n}\n',
        { filePath: resolve(ROOT, 'src/canvas/synthetic.js') }
      );

      assert.equal(result.errorCount, 1);
      assert.equal(result.messages[0].ruleId, 'bpd/translated-text');
      assert.equal(result.messages[0].line, 2);
    });

    it('finds nothing in the sources of the library', async () => {
      const eslint = new ESLint({ cwd: ROOT });

      const results = await eslint.lintFiles([ 'src' ]);

      assert.ok(results.length > 40);
      assert.deepEqual(results.flatMap((result) => result.messages.filter((message) => message.severity === 2)), []);
    });
  });

  describe('catalogue', () => {

    it('has keys for every subpath with texts', () => {
      for (const subpath of Object.keys(KEYS_BY_SUBPATH)) {
        assert.ok(SUBPATHS.includes(subpath), subpath);
        assert.ok(KEYS_BY_SUBPATH[subpath].length > 0, subpath);
      }

      assert.ok(KEYS.length >= 46);
      assert.equal(new Set(KEYS).size, KEYS.length);
    });

    it('collects every texts module under src', () => {
      const files = readdirSync(resolve(ROOT, 'src'), { recursive: true })
        .map((file) => String(file).replaceAll('\\', '/'))
        .filter((file) => /(^|[/-])texts\.js$|(^|\/)translate\.js$/.test(file))
        .sort();

      assert.deepEqual(files, Object.keys(TEXT_MODULES).sort());
      assert.deepEqual([ ...new Set(Object.values(TEXT_MODULES).flat()) ].sort(), Object.keys(KEYS_BY_SUBPATH).sort());
    });

    it('contains every text literal of the texts modules', () => {
      for (const [ file, subpaths ] of Object.entries(TEXT_MODULES)) {
        const source = readFileSync(resolve(ROOT, 'src', file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

        const literals = [ ...source.matchAll(/(?<![\w.])'((?:[^'\\\n]|\\.)*)'/g) ]
          .map((match) => match[1])

          // A lower-case word alone is a value of the code, such as 'error' or 'function'.
          .filter((text) => /\p{L}/u.test(text) && !/^\.{1,2}\//.test(text) && !/^[a-z]+$/.test(text));

        assert.ok(literals.length > 0 || /^export \{[^}]*\} from /m.test(source), file);

        for (const literal of literals) {
          for (const subpath of subpaths) {
            assert.ok(
              KEYS_BY_SUBPATH[subpath].includes(literal),
              `${file}: ${JSON.stringify(literal)} is not in the catalogue of ${subpath}`
            );
          }
        }
      }
    });

    it('is the table of docs/i18n.md', () => {
      const guide = readFileSync(resolve(ROOT, 'docs/i18n.md'), 'utf8');

      const rows = [ ...guide.matchAll(/^\| `([^`]+)` \| `[^`]+` \| ((?:`\.\/[a-z-]+`(?:, )?)+) \|$/gm) ];

      assert.deepEqual(rows.map(([ , key ]) => key).sort(), [ ...KEYS ].sort());

      for (const [ , key, usedBy ] of rows) {
        const subpaths = Object.keys(KEYS_BY_SUBPATH).filter((subpath) => KEYS_BY_SUBPATH[subpath].includes(key));

        assert.deepEqual([ ...usedBy.matchAll(/`([^`]+)`/g) ].map((match) => match[1]).sort(), subpaths.sort(), key);
      }
    });

    it('pairs the two forms of every count', () => {
      for (const [ one, other ] of PLURAL_PAIRS) {
        assert.deepEqual(placeholdersOf(one), placeholdersOf(other));
        assert.ok(placeholdersOf(one).some((name) => name === 'count' || name === 'total'), one);
      }

      assert.equal(PLURAL_PAIRS.length, 6);
    });
  });

  describe('German example', () => {

    it('covers every key', () => {
      assert.deepEqual(checkTranslation(de), []);
      assert.deepEqual(Object.keys(de).sort(), [ ...KEYS ].sort());
    });

    it('keeps the placeholders of every key', () => {
      for (const key of KEYS) {
        assert.deepEqual(placeholdersOf(de[key]), placeholdersOf(key), key);
      }
    });

    it('translates every text', () => {
      const same = KEYS.filter((key) => de[key] === key);

      // "Element" is the same word in both languages. The template that
      // joins two messages holds no word at all.
      assert.deepEqual(same, [ 'Element', '{first} · {second}' ]);
    });

    for (const key of KEYS) {

      it(`fails without the key ${JSON.stringify(key)}`, () => {
        const incomplete = { ...de };

        delete incomplete[key];

        assert.deepEqual(checkTranslation(incomplete), [ `missing key ${JSON.stringify(key)}` ]);
      });
    }

    it('fails for an unknown key, an empty text and a wrong placeholder', () => {
      assert.match(checkTranslation({ ...de, 'No such text': 'x' }).join('\n'), /unknown key "No such text"/);
      assert.match(checkTranslation({ ...de, Close: ' ' }).join('\n'), /"Close" has an empty text/);
      assert.match(
        checkTranslation({ ...de, '{count} findings': '{anzahl} Befunde' }).join('\n'),
        /unknown placeholder \{anzahl\}[\s\S]*lacks the placeholder \{count\}/
      );
      assert.match(checkTranslation(null).join('\n'), /must be an object/);
    });

    it('accepts plural categories with the category "other"', () => {
      const plural = { ...de, '{count} errors': { few: '{count} a', many: '{count} b', other: '{count} c' } };

      assert.deepEqual(checkTranslation(plural), []);
      assert.match(
        checkTranslation({ ...de, '{count} errors': { few: '{count} a' } }).join('\n'),
        /must be a text or an object with the plural category "other"/
      );
    });

    it('is a plain module without imports', () => {
      for (const file of [ 'examples/i18n/de.js', 'examples/i18n/translate.js' ]) {
        assert.doesNotMatch(readFileSync(resolve(ROOT, file), 'utf8'), /^\s*import\s/m, file);
      }
    });
  });

  describe('command line', () => {

    it('exits with 0 for the German example', () => {
      const result = run();

      assert.equal(result.status, 0, result.stderr);
      assert.match(result.stdout, /examples\/i18n\/de\.js: covers all \d+ keys/);
    });

    it('exits with 1 for a translation with a missing key', () => {
      const incomplete = { ...de };

      delete incomplete['Show details'];

      const result = run(writeTranslation('incomplete.mjs', incomplete));

      assert.equal(result.status, 1);
      assert.match(result.stderr, /missing key "Show details"/);
    });

    it('exits with 1 for a file that is no module', () => {
      assert.equal(run(join(directory, 'missing.mjs')).status, 1);
    });

    it('prints the keys per subpath', () => {
      const result = run('--keys');

      assert.equal(result.status, 0);
      assert.match(result.stdout, /^\.\/host\n {2}Close$/m);
    });

    it('is a step of npm run verify', () => {
      assert.equal(pkg.scripts.i18n, 'node tools/check-i18n.mjs');
      assert.match(pkg.scripts.verify, /npm run i18n/);
      assert.match(pkg.scripts.verify, /npm run lint/);
    });
  });

  describe('docs/i18n.md', () => {
    const guide = readFileSync(resolve(ROOT, 'docs/i18n.md'), 'utf8');

    it('lists every key with its German example', () => {
      for (const key of KEYS) {
        assert.ok(guide.includes(`| \`${key}\` | \`${de[key]}\` |`), `docs/i18n.md lacks ${JSON.stringify(key)}`);
      }
    });

    it('lists every plural pair', () => {
      for (const [ one, other ] of PLURAL_PAIRS) {
        assert.ok(guide.includes(`| \`${one}\` | \`${other}\` |`), one);
      }
    });
  });
});
