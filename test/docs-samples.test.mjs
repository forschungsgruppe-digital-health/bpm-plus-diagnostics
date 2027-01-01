// Guards for the integration guide and the migration guide (issue #20), and
// for the render hook sample of the host renderers guide (issue #46).
//
// Acceptance criterion: every code sample is covered by a test or taken from
// one. The guides therefore show regions of files under `examples/`, and the
// page, the stylesheet and the configuration of a host as whole files. This
// test proves that a shown block equals its file. The Vitest suites under
// `test/unit/docs-samples` and `test/browser/docs-samples` run the files.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { readDisplays } from '../src/core/index.js';

import { ROOT, pkg } from './helpers.mjs';

const GUIDES = {
  'docs/integration-guide.md': 'examples/integration',
  'docs/migration-guide.md': 'examples/migration'
};

// Not a sample. It stands for the hook file of an extension.
const HOOK_STAND_IN = 'examples/migration/usePropertiesPanelError.js';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

function listFiles(directory) {
  return readdirSync(resolve(ROOT, directory), { withFileTypes: true }).flatMap((entry) => (
    entry.isDirectory() ? listFiles(`${directory}/${entry.name}`) : [ `${directory}/${entry.name}` ]
  ));
}

/**
 * The regions of a sample file. A region starts with `// #region <name>` and
 * ends with `// #endregion`.
 *
 * @return {Map<string, string>}
 */
function regions(file) {
  const found = new Map();

  let name = null;
  let lines = [];

  for (const line of read(file).split('\n')) {
    const start = line.match(/^\/\/ #region (\S+)$/);

    if (start) {
      assert.equal(name, null, `${file}: region "${start[1]}" starts inside "${name}"`);
      assert.ok(!found.has(start[1]), `${file}: region "${start[1]}" exists twice`);

      name = start[1];
      lines = [];
    } else if (line === '// #endregion') {
      assert.notEqual(name, null, `${file}: #endregion without a region`);

      found.set(name, lines.join('\n'));
      name = null;
    } else if (name !== null) {
      lines.push(line);
    }
  }

  assert.equal(name, null, `${file}: region "${name}" never ends`);

  return found;
}

/**
 * The fenced code blocks of a guide, each with the line in front of it.
 *
 * @return {Array<{ language: string, code: string, marker: string }>}
 */
function codeBlocks(text) {
  const lines = text.split('\n');
  const blocks = [];

  for (let index = 0; index < lines.length; index++) {
    const open = lines[index].match(/^```(\S*)$/);

    if (!open) {
      continue;
    }

    const end = lines.indexOf('```', index + 1);

    assert.notEqual(end, -1, 'a code block never ends');

    blocks.push({
      language: open[1],
      code: lines.slice(index + 1, end).join('\n'),
      marker: lines[index - 1] || ''
    });

    index = end;
  }

  return blocks;
}

const MARKER = /^<!-- sample: (\S+)#(\S+) -->$/;

// A JSON file has no comments and so no regions. The guide shows all of it.
// The same holds for the page and the stylesheet of a host.
const FILE_MARKER = /^<!-- sample: (\S+\.(json|html|css)) -->$/;

// The files of a page: the guide shows them as a whole, as it shows a JSON file.
const isPageFile = (file) => /\.(html|css)$/.test(file);

// The header line of a sample that names the test which runs it.
const TEST_LINE = /^\/\/ (test\/(?:unit|browser)\/docs-samples\/\S+\.test\.js) runs it\.$/m;

/** The specifiers of the static imports of a module. */
const importsOf = (source) => [ ...source.matchAll(/^(?:import|export)\s[^'"]*?['"]([^'"]+)['"];?$/gm) ]
  .map((match) => match[1]);

// A static import may span several lines.
const allImportsOf = (source) => [
  ...new Set([
    ...importsOf(source),
    ...[ ...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g) ].map((match) => match[1])
  ])
];

const importsFile = (importer, file) => allImportsOf(read(importer))
  .some((specifier) => specifier.startsWith('.') && resolve(ROOT, dirname(importer), specifier) === resolve(ROOT, file));

const exported = new Set(Object.keys(pkg.exports).map((key) => (key === '.' ? pkg.name : `${pkg.name}/${key.slice(2)}`)));

describe('docs samples', () => {

  for (const [ guide, directory ] of Object.entries(GUIDES)) {

    describe(guide, () => {
      const text = read(guide);
      const blocks = codeBlocks(text);
      const files = listFiles(directory).filter((file) => file !== HOOK_STAND_IN);
      const samples = files.filter((file) => file.endsWith('.js'));
      const configurations = files.filter((file) => file.endsWith('.json'));
      const pageFiles = files.filter(isPageFile);

      /** @type {Map<string, Set<string>>} */
      const shown = new Map();

      it('has code samples', () => {
        assert.ok(blocks.filter(({ language }) => language === 'js').length >= 5);
      });

      it('holds only JavaScript, JSON, HTML, CSS and sample files of these kinds', () => {
        assert.deepEqual(files.filter((file) => !/\.(js|json|html|css)$/.test(file)), []);
      });

      it('shows only JavaScript, HTML and CSS taken from a sample file, JSON and install commands', () => {
        for (const { language, code, marker } of blocks) {
          assert.ok([ 'js', 'json', 'html', 'css', 'sh' ].includes(language), `unexpected code block language "${language}"`);

          if (language === 'html' || language === 'css') {
            assert.match(marker, FILE_MARKER, `a ${language} block has no sample marker in front of it`);
          }

          // A shell block holds nothing but install commands.
          if (language === 'sh') {
            for (const line of code.split('\n')) {
              assert.ok(line.startsWith('npm install '), `unexpected command "${line}"`);
            }
          }
        }
      });

      it('takes every JavaScript block verbatim from a region of a sample file', () => {
        for (const { language, code, marker } of blocks.filter((block) => block.language === 'js')) {
          const match = marker.match(MARKER);

          assert.ok(match, `a js block has no sample marker in front of it:\n${code.slice(0, 120)}`);

          const [ , file, region ] = match;

          assert.ok(file.startsWith(`${directory}/`), `${file} is outside ${directory}`);
          assert.ok(existsSync(resolve(ROOT, file)), `${file} does not exist`);

          const source = regions(file).get(region);

          assert.notEqual(source, undefined, `${file} has no region "${region}"`);
          assert.equal(code, source, `${guide} differs from ${file}#${region}. Copy the region into the guide.`);
          assert.equal(language, 'js');

          shown.set(file, (shown.get(file) || new Set()).add(region));
        }
      });

      it('has no sample marker without a code block', () => {
        const markers = text.split('\n').filter((line) => MARKER.test(line));

        assert.equal(markers.length, blocks.filter(({ language }) => language === 'js').length);
      });

      it('shows every region of every sample file', () => {
        for (const file of samples) {
          const names = [ ...regions(file).keys() ];

          assert.ok(names.length > 0, `${file} has no region`);

          for (const name of names) {
            assert.ok(shown.get(file)?.has(name), `${guide} does not show ${file}#${name}`);
          }
        }
      });

      it('shows every JSON, HTML and CSS file as a whole, and marks no other block of these kinds', () => {
        const marked = blocks.filter(({ marker }) => FILE_MARKER.test(marker));

        assert.deepEqual(
          marked.map(({ marker }) => marker.match(FILE_MARKER)[1]).sort(),
          [ ...configurations, ...pageFiles ].sort()
        );

        for (const { language, code, marker } of marked) {
          const [ , file, extension ] = marker.match(FILE_MARKER);

          assert.equal(language, extension);
          assert.equal(`${code}\n`, read(file), `${guide} differs from ${file}. Copy the file into the guide.`);
        }

        assert.equal(text.split('\n').filter((line) => FILE_MARKER.test(line)).length, marked.length);
      });

      for (const file of pageFiles) {

        // The guide shows a page and a stylesheet as whole files, so they carry
        // no line that names a test. The sample that belongs to them names it.
        it(`${file} belongs to a sample that names its test`, () => {

          // A stylesheet is imported by a sample. A page loads a sample as its script.
          const owner = file.endsWith('.css')
            ? samples.find((sample) => importsFile(sample, file))
            : samples.find((sample) => (
              [ ...read(file).matchAll(/<script type="module" src="([^"]+)"><\/script>/g) ]
                .some(([ , src ]) => resolve(ROOT, dirname(file), src) === resolve(ROOT, sample))
            ));

          assert.ok(owner, `no sample belongs to ${file}`);

          const [ , test ] = read(owner).match(TEST_LINE) || [];

          assert.ok(test, `${owner} does not name its test`);
          assert.ok(existsSync(resolve(ROOT, test)), `${test} does not exist`);

          const expected = relative(dirname(resolve(ROOT, test)), resolve(ROOT, owner));

          assert.ok(allImportsOf(read(test)).includes(expected), `${test} does not import ${expected}`);
        });
      }

      for (const file of configurations) {

        // A JSON file cannot name its test in a comment, as a sample does.
        it(`${file} is imported by a test of the samples and by a sample`, () => {
          const tests = [ 'test/unit/docs-samples', 'test/browser/docs-samples' ].flatMap(listFiles);

          assert.ok(tests.some((test) => importsFile(test, file)), `no test of the samples imports ${file}`);
          assert.ok(samples.some((sample) => importsFile(sample, file)), `no sample imports ${file}`);
        });
      }

      for (const file of samples) {

        describe(file, () => {
          const source = read(file);
          const test = source.match(/^\/\/ (test\/(?:unit|browser)\/docs-samples\/\S+\.test\.js) runs it\.$/m);

          it('names the test that runs it, and that test imports it', () => {
            assert.ok(test, `${file} does not name its test`);
            assert.ok(existsSync(resolve(ROOT, test[1])), `${test[1]} does not exist`);

            const expected = relative(dirname(resolve(ROOT, test[1])), resolve(ROOT, file));

            assert.ok(allImportsOf(read(test[1])).includes(expected), `${test[1]} does not import ${expected}`);
          });

          it('names the guide that shows it', () => {
            assert.ok(source.includes(`// ${guide} shows this file.`));
          });

          it('imports the library by its package name and by existing exports only', () => {
            for (const specifier of allImportsOf(source)) {
              assert.doesNotMatch(specifier, /(^|\/)src\//, `${file} imports the sources directly: ${specifier}`);

              if (specifier.startsWith(pkg.name)) {
                assert.ok(exported.has(specifier), `${file} imports ${specifier}, which is no export`);
              }
            }
          });
        });
      }
    });
  }

  // The render hook sample of the host renderers guide (issue #46). The guide
  // also holds short snippets without a marker. Only the marked blocks are
  // samples.
  describe('docs/host-renderers.md', () => {
    const guide = 'docs/host-renderers.md';
    const sample = 'examples/host/render-hook.js';
    const runner = 'test/unit/docs-samples/host-renderers.test.js';

    const text = read(guide);
    const source = read(sample);
    const marked = codeBlocks(text).filter(({ marker }) => MARKER.test(marker));

    it('takes every marked block verbatim from a region of the sample file', () => {
      assert.ok(marked.length >= 4);

      for (const { language, code, marker } of marked) {
        const [ , file, region ] = marker.match(MARKER);

        assert.equal(language, 'js');
        assert.equal(file, sample);

        const expected = regions(file).get(region);

        assert.notEqual(expected, undefined, `${file} has no region "${region}"`);
        assert.equal(code, expected, `${guide} differs from ${file}#${region}. Copy the region into the guide.`);
      }
    });

    it('has no sample marker without a code block', () => {
      assert.equal(text.split('\n').filter((line) => MARKER.test(line)).length, marked.length);
    });

    it('shows every region of the sample file', () => {
      const shown = new Set(marked.map(({ marker }) => marker.match(MARKER)[2]));

      assert.deepEqual([ ...regions(sample).keys() ].sort(), [ ...shown ].sort());
    });

    it('the sample names the guide and its test, and that test imports it', () => {
      assert.ok(source.includes(`// ${guide} shows this file.`));
      assert.ok(source.includes(`// ${runner} runs it.`));

      const expected = relative(dirname(resolve(ROOT, runner)), resolve(ROOT, sample));

      assert.ok(allImportsOf(read(runner)).includes(expected), `${runner} does not import ${expected}`);
      assert.ok(text.includes(`\`${runner}\``), `${guide} does not name ${runner}`);
      assert.ok(text.includes(`](../${sample})`), `${guide} does not link ${sample}`);
    });

    it('the sample imports the library by its package name and by existing exports only', () => {
      const specifiers = allImportsOf(source);

      assert.ok(specifiers.includes(`${pkg.name}/host`));

      for (const specifier of specifiers) {
        assert.doesNotMatch(specifier, /(^|\/)src\//, `${sample} imports the sources directly: ${specifier}`);
        assert.ok(exported.has(specifier), `${sample} imports ${specifier}, which is no export`);
      }
    });

    it('covers adjust, replace and suppress for the banner and the toast', () => {
      for (const region of [ 'banner', 'toast' ]) {
        const code = regions(sample).get(region);

        assert.match(code, /\/\/ Suppress\./, region);
        assert.match(code, /\/\/ Replace\./, region);
        assert.match(code, /\/\/ Adjust\./, region);
        assert.match(code, /return false;/, region);
        assert.match(code, /createDefault\(\)/, region);
      }
    });

    it('names only parts of the default notice that the renderers set', () => {
      const start = text.indexOf('\n### The parts of the default notice\n');

      assert.notEqual(start, -1, 'missing section "The parts of the default notice"');

      const [ section ] = text.slice(start + 1).split(/\n#{2,3} /);
      const classes = [ ...section.matchAll(/`(bpd-notice[\w-]*)`/g) ].map((match) => match[1]);

      assert.ok(classes.length >= 8);

      const renderers = [ 'notice.js', 'toast.js', 'icons.js' ].map((file) => read(`src/host/${file}`)).join('\n');

      for (const name of classes) {
        assert.match(renderers, new RegExp(`['\`" ]${name}['\`" ]`), `no renderer sets the class "${name}"`);
      }
    });
  });

  // The host with the three sibling extensions. They are no dependencies of
  // this repository, so no test runs the sample. These guards keep the page
  // and the file in step and check what can be checked without the packages.
  describe('docs/several-extensions.md', () => {
    const guide = 'docs/several-extensions.md';
    const sample = 'examples/several-extensions/host.js';

    const text = read(guide);
    const source = read(sample);
    const marked = codeBlocks(text).filter(({ marker }) => MARKER.test(marker));

    it('takes its sample verbatim from the region of the sample file', () => {
      assert.equal(marked.length, 1);

      const [ { language, code, marker } ] = marked;
      const [ , file, region ] = marker.match(MARKER);

      assert.equal(language, 'js');
      assert.equal(file, sample);
      assert.deepEqual([ ...regions(sample).keys() ], [ region ]);
      assert.equal(code, regions(sample).get(region), `${guide} differs from ${sample}. Copy the region into the guide.`);

      assert.ok(source.includes(`// ${guide} shows this file.`));
      assert.ok(text.includes(`](../${sample})`), `${guide} does not link ${sample}`);
    });

    it('the sample imports this library by its package name and by existing exports only', () => {
      const own = allImportsOf(source).filter((specifier) => specifier.startsWith(`${pkg.name}`));

      assert.ok(own.length >= 4);

      for (const specifier of allImportsOf(source)) {
        assert.doesNotMatch(specifier, /(^|\/)src\//, `${sample} imports the sources directly: ${specifier}`);
      }

      for (const specifier of own) {
        assert.ok(exported.has(specifier), `${sample} imports ${specifier}, which is no export`);
      }
    });

    it('the sample loads the three extensions and moves the marker to the free corner', () => {
      for (const name of [ 'medical-terminology', 'fhir-mapping', 'synthea-module' ]) {
        assert.match(source, new RegExp(`from '@forschungsgruppe-digital-health/bpmn-extension-${name}[/']`), name);
      }

      assert.match(source, /mt: \w+,\n\s+fm: \w+,\n\s+synthea: \w+\n/);
      assert.match(source, /markers: \{ corner: 'bottom-left' \}/);
    });

    it('the install command names every package of the sample that npm does not bring by itself', () => {
      const install = codeBlocks(text).find(({ language, code }) => language === 'bash' && code.startsWith('npm install'));

      assert.ok(install, `${guide} has no install command`);

      const installed = install.code.split(/[\s\\]+/).slice(2).map((spec) => spec.replace(/(?!^)@[^/]*$/, ''));

      // The medical terminology and the FHIR mapping extension name these as
      // required peers, so npm installs them. Every peer of this library that
      // the sample uses is optional, and npm installs no optional peer.
      const required = [ 'bpmn-js', 'bpmn-js-properties-panel', '@bpmn-io/properties-panel' ];

      const packages = new Set(allImportsOf(source)
        .filter((specifier) => !specifier.startsWith('.'))
        .map((specifier) => specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/')));

      assert.ok(packages.has('bpmn-js-bpmnlint'));
      assert.equal(pkg.peerDependenciesMeta['bpmn-js-bpmnlint'].optional, true);

      for (const name of packages) {
        assert.ok(
          installed.includes(name) || required.includes(name),
          `${sample} imports ${name}, which the install command of ${guide} does not bring`
        );
      }
    });

    it('adds none of the three extensions to package.json', () => {
      assert.doesNotMatch(JSON.stringify(pkg), /bpmn-extension-(medical-terminology|fhir-mapping|synthea-module)/);
    });

    it('the lowest versions without the Synthea module are those of test/matrix.json', () => {
      const matrix = JSON.parse(read('test/matrix.json'));

      for (const peer of [ 'bpmn-js', 'diagram-js', 'bpmn-js-properties-panel', '@bpmn-io/properties-panel' ]) {
        assert.ok(text.includes(`| \`${peer}\` | ${matrix.peers[peer].lowest} |`), `no row for ${peer}`);
      }
    });
  });

  describe('acceptance criteria of issue #20', () => {
    const migration = read('docs/migration-guide.md');

    const sectionOf = (heading) => {
      const start = migration.indexOf(`\n${heading}\n`);

      assert.notEqual(start, -1, `missing section "${heading}"`);

      const rest = migration.slice(start + heading.length + 2);
      const end = rest.search(/\n#{2,3} /);

      return end === -1 ? rest : rest.slice(0, end);
    };

    it('the migration guide contains a before and an after example', () => {
      assert.match(sectionOf('### Before'), /<!-- sample: examples\/migration\/before\/CodeEntry\.js#before -->\n```js\n/);
      assert.match(sectionOf('### After'), /<!-- sample: examples\/migration\/after\/CodeEntry\.js#after -->\n```js\n/);
    });

    it('the before example uses the hook and the after example reports through set(source, findings)', () => {
      const before = read('examples/migration/before/CodeEntry.js');
      const after = read('examples/migration/after/CodeEntry.js');
      const helper = read('examples/migration/after/findings.js');

      assert.match(before, /usePropertiesPanelErrors\(\{ \[id\]: error \}, eventBus\)/);
      assert.doesNotMatch(before, /bpmPlusDiagnostics/);

      assert.match(after, /injector\.get\('bpmPlusDiagnostics', false\)/);
      assert.match(after, /reportEntryError\(diagnostics, element, id, error\)/);
      assert.match(helper, /diagnostics\.set\(SOURCE, /);
    });

    it('no migration sample depends on this package at load time', () => {
      for (const file of listFiles('examples/migration')) {
        for (const specifier of allImportsOf(read(file))) {
          assert.ok(!specifier.startsWith(pkg.name), `${file} imports ${specifier}`);
        }
      }
    });

    // npm ignores `peerDependenciesMeta` without the entry in `peerDependencies`.
    it('the optional peer snippet names this package', () => {
      for (const guide of [ migration, read('docs/producer-api.md') ]) {
        const [ snippet ] = codeBlocks(guide).filter(({ language }) => language === 'json');

        assert.ok(snippet, 'missing JSON snippet');
        assert.deepEqual(JSON.parse(snippet.code), {
          peerDependencies: { [pkg.name]: '>=0.1.0-rc.5' },
          peerDependenciesMeta: { [pkg.name]: { optional: true } }
        });
      }
    });

    it('the migration guide covers the named topics', () => {
      for (const topic of [
        '`usePropertiesPanelErrors`',
        '`propertiesPanel.setErrors`',
        '`bpmPlusDiagnostics.set(source, findings)`',
        "injector.get('bpmPlusDiagnostics', false)",
        '`path`',
        '`propertiesPanel.entryIds`',
        '`getEntryId`',
        '## The sibling extensions',
        '`bpmn-extension-medical-terminology`',
        '`bpmn-extension-fhir-mapping`',
        '`bpmn-extension-synthea-module`',
        '(integration-guide.md#next-to-other-extensions)'
      ]) {
        assert.ok(migration.includes(topic), `the migration guide does not mention ${topic}`);
      }
    });

    it('the integration guide covers every subpath, both modes, the baseline and DMN', () => {
      const integration = read('docs/integration-guide.md');

      for (const subpath of Object.keys(pkg.exports).filter((key) => key !== './package.json' && !key.endsWith('.css'))) {
        assert.ok(integration.includes(`| \`${subpath}\` |`), `no table row for ${subpath}`);
      }

      for (const heading of [
        '### Mode `owner`',
        '### Mode `consumer`',
        '## DMN wiring',
        '## The compatibility baseline',
        '### What degrades on old peers'
      ]) {
        assert.ok(integration.includes(`\n${heading}\n`), `missing section "${heading}"`);
      }
    });

    it('the baseline table of the integration guide equals test/matrix.json', () => {
      const integration = read('docs/integration-guide.md');
      const matrix = JSON.parse(read('test/matrix.json'));

      for (const [ peer, { lowest, latest } ] of Object.entries(matrix.peers)) {
        assert.ok(
          integration.includes(`| \`${peer}\` | ${lowest} | ${latest} |`),
          `the baseline table has no row "${peer} | ${lowest} | ${latest}"`
        );
      }
    });

    // The guides are for users. The tests of a sample are named in the sample
    // file, and docs/testing.md explains the tests.
    it('the guides hold no table of test files and say that the samples run as tests', () => {
      for (const guide of Object.keys(GUIDES)) {
        const text = read(guide);

        assert.doesNotMatch(text, /^\| .*`test\/[^`]+\.test\.m?js`/m, `${guide} lists a test file in a table`);
        assert.doesNotMatch(text, /^## Tests of the samples$/m, guide);
        assert.match(text, /The tests run these files/, guide);
      }
    });

    it('the integration guide lists how the three sibling extensions report', () => {
      const integration = read('docs/integration-guide.md');
      const start = integration.indexOf('\n## Next to other extensions\n');

      assert.notEqual(start, -1);

      const section = integration.slice(start + 1).split(/\n## /)[0];

      for (const name of [ 'medical-terminology', 'fhir-mapping', 'synthea-module' ]) {
        assert.match(section, new RegExp(`^\\| bpmn-extension-${name} \\|`, 'm'), name);
      }

      assert.ok(section.includes('](several-extensions.md)'));
    });

    it('the samples are not part of the published package', () => {
      assert.ok(!pkg.files.some((entry) => entry.startsWith('examples')));
    });
  });

  // The recommended set of displays, its file and the button of the toast.
  describe('acceptance criteria of the issues #66 and #72', () => {
    const FILE = 'examples/integration/diagnostics.json';

    const guide = read('docs/integration-guide.md');
    const recommended = JSON.parse(read(FILE));

    const choosing = guide.slice(guide.indexOf('\n## Choosing displays\n'), guide.indexOf('\n## The exports one by one\n'));

    it('the BPMN and the DMN sample load one file and ask readDisplays', () => {
      for (const sample of [ 'examples/integration/bpmn-host.js', 'examples/integration/dmn-host.js' ]) {
        const source = read(sample);

        assert.ok(importsFile(sample, FILE), `${sample} does not import ${FILE}`);
        assert.match(source, /const displays = readDisplays\(config\);/);

        for (const name of [ 'banner', 'toast', 'findingsList' ]) {
          assert.match(source, new RegExp(`displays\\.${name}\\b`), `${sample} does not ask for "${name}"`);
        }
      }
    });

    it('the file holds the recommended set that the guide lists', () => {
      assert.deepEqual(recommended, {
        displays: { banner: false, toast: false, propertiesPanel: true, markers: true, findingsList: true, counter: false },
        findingsList: { collapsible: true, collapsed: false }
      });

      for (const row of [
        '| 2 markers | on |',
        '| 4 to 6 in the panel, 7 with a mirror rule | on |',
        '| 8 findings list | on, expanded at the start |',
        '| 1 banner | off |',
        '| 9 toast | off |',
        '| 3 counter | off |'
      ]) {
        assert.ok(choosing.includes(row), `the guide has no row "${row}"`);
      }

      // A display that is off says when a host turns it on.
      const table = [ ...choosing.matchAll(/^\| [^|]+ \| (on|off)[^|]* \| [^|]+ \|([^|]*)\|$/gm) ];

      assert.equal(table.length, 6);

      for (const [ row, state, when ] of table) {
        assert.equal(when.trim() !== '', state === 'off', row);
      }
    });

    it('the recommended set is the default of the library, in the sample and in the demo', () => {
      assert.deepEqual(recommended.displays, readDisplays());
      assert.equal(read('demo/src/diagnostics.json'), read(FILE));
    });

    it('displays.md lists the default of each switch', () => {
      const rows = [ ...read('docs/displays.md').matchAll(/^\| `(\w+)` \| (on|off) \|/gm) ]
        .map(([ , name, state ]) => [ name, state === 'on' ]);

      assert.equal(rows.length, 6);
      assert.deepEqual(Object.fromEntries(rows), { ...readDisplays() });

      // The first file on the page writes the defaults out.
      const [ , file ] = read('docs/displays.md').match(/```json\n([\s\S]*?)\n```/);

      assert.deepEqual(JSON.parse(file).displays, readDisplays());
    });

    it('the guides name the findings list as the place of an application finding', () => {
      const scopes = read('docs/concepts.md').match(/^\| `application` \|.*$/m)[0];

      assert.ok(scopes.includes('| Findings list, and the banner if the host turns it on |'), scopes);

      const adapter = read('docs/properties-panel-adapter.md');
      const mirror = adapter.slice(adapter.indexOf('\n## Mirrored hints (number 7)\n')).replace(/\s+/g, ' ');

      assert.ok(mirror.includes('The findings list shows it. So does the banner of the host, if the host turns it on.'));
    });

    it('no document says that a missing switch means on', () => {
      const files = [ 'README.md', 'demo/README.md', ...listFiles('docs').filter((file) => file.endsWith('.md')) ];

      for (const file of [ ...files, ...listFiles('src'), ...listFiles('types'), ...listFiles('demo/src') ]) {
        assert.doesNotMatch(
          read(file).replace(/\s+(\*|\/\/)?\s*/g, ' '),
          /missing (name|key|switch) means on\b|every display is on\b|on by default, all of them|gets every display\b|finding now reaches every display\b(?! that is on)/i,
          file
        );
      }
    });

    it('the guide says what a host gives up without the banner', () => {
      const start = choosing.indexOf('\n### Without the banner\n');

      assert.ok(start > -1);

      const text = choosing.slice(start, choosing.indexOf('\n### The configuration file\n')).replace(/\s+/g, ' ');

      assert.ok(text.includes('By default it shows in the findings list only.'));
      assert.ok(text.includes('**A host that runs without a findings list should turn the banner on.**'));
      assert.ok(text.includes('A collapsed list hides the state behind a count in its header'));
    });

    it('the guide names the pairs that should not be combined and warns about elements that are not selected', () => {
      const start = choosing.indexOf('\n### Displays that should not be combined\n');
      const warning = choosing.indexOf('\n### Errors at elements that are not selected\n');

      assert.ok(start > -1 && warning > start);

      const pairs = choosing.slice(start, warning);

      assert.ok(pairs.includes('| Counter (3) and findings list (8) |'));
      assert.ok(pairs.includes('| Counter (3) and the button of an active bpmn-js-bpmnlint |'));

      const text = choosing.slice(warning).replace(/\s+/g, ' ');

      assert.ok(text.includes('(1, 9 and 4 to 7) alone hide errors.'));
      assert.ok(text.includes('**Do not switch off the markers and the list together.**'));
    });

    it('the guides call only members of the findings list that exist', () => {
      const declaration = read('types/findings-list.d.ts').match(/^export interface FindingsList \{\n([\s\S]*?)\n\}/m)[1];
      const members = new Set([ ...declaration.matchAll(/^ {2}(?:readonly )?(\w+)[(:]/gm) ].map((match) => match[1]));

      assert.ok(members.has('setCollapsed') && members.has('element'));

      for (const file of [ 'docs/host-renderers.md', 'docs/integration-guide.md', 'docs/findings-list.md' ]) {
        const text = read(file);

        // The method that never existed.
        assert.doesNotMatch(text, /findingsList\.open\(/, file);

        const calls = codeBlocks(text).flatMap(({ code }) => [ ...code.matchAll(/(?<![\w./-])list\.(\w+)/g) ].map((match) => match[1]));

        assert.ok(calls.length > 0, `${file} uses no list`);

        for (const name of calls) {
          assert.ok(members.has(name), `${file} calls list.${name}, which does not exist`);
        }
      }
    });
  });

  describe('README', () => {
    const readme = read('README.md');

    it('links every guide under docs/', () => {
      for (const name of readdirSync(resolve(ROOT, 'docs')).filter((entry) => entry.endsWith('.md'))) {
        assert.ok(readme.includes(`](docs/${name})`), `README.md does not link docs/${name}`);
      }
    });

    it('links the architecture documentation, the ADRs and the mockup', () => {
      for (const target of [ 'docs/arc42/README.md', 'docs/adr/', 'docs/mockups/editor-mockup.html' ]) {
        assert.ok(readme.includes(`](${target})`), `README.md does not link ${target}`);
      }
    });

    it('calls no subpath a placeholder', () => {
      assert.doesNotMatch(readme, /placeholder/i);
    });

    it('states the peer ranges of package.json', () => {
      for (const [ peer, range ] of Object.entries(pkg.peerDependencies)) {
        assert.ok(readme.includes(`| \`${peer}\` | \`${range}\` |`), `README.md has no row "${peer} | ${range}"`);
      }
    });
  });
});
