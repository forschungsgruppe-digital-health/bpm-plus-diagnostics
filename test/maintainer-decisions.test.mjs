// Guards for the maintainer decisions of 2026-12-22 (issue #47).
//
// The decisions concern the repository, the release and the documentation:
// no screenshots and no font host, a committed lock file with `npm ci`, the
// Pages deploy, the second registry and the decision table in
// docs/open-questions.md.
// test/release.test.mjs guards the release workflow and the release check.
//
// These tests read files only. They list the tracked files through git.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, pkg, readJson } from './helpers.mjs';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

const WORKFLOWS = '.github/workflows';

const DEMO_URL = 'https://forschungsgruppe-digital-health.github.io/bpm-plus-diagnostics/';

const DECISION_DATE = '2026-12-22';

/**
 * Paths of the tracked files, or null outside a git checkout.
 *
 * @return {string[] | null}
 */
function trackedFiles() {
  const result = spawnSync('git', [ 'ls-files', '-z' ], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

  if (result.error || result.status !== 0) {
    return null;
  }

  return result.stdout.split('\0').filter(Boolean);
}

const TRACKED = trackedFiles();

// A file that git tracks and that still exists in the working tree.
const present = (file) => existsSync(resolve(ROOT, file));

// Git also tracks the links to the skill folders. The files behind them are
// tracked under their own path.
const isFile = (file) => statSync(resolve(ROOT, file)).isFile();

const BINARY = /\.(png|jpe?g|gif|webp|bmp|ico|pdf|woff2?|ttf|otf|eot|zip|gz)$/i;

describe('maintainer decisions of 2026-12-22', () => {

  describe('screenshots', () => {

    it('tracks no file under docs/screenshots', (t) => {
      if (!TRACKED) {
        return t.skip('not a git checkout');
      }

      assert.deepEqual(TRACKED.filter((file) => file.startsWith('docs/screenshots/') && present(file)), []);
    });

    it('tracks no raster image at all', (t) => {
      if (!TRACKED) {
        return t.skip('not a git checkout');
      }

      assert.deepEqual(TRACKED.filter((file) => /\.(png|jpe?g|gif|webp|bmp)$/i.test(file) && present(file)), []);
    });

    it('ignores the output folder of the screenshot tests', () => {
      assert.match(read('.gitignore'), /^docs\/screenshots\/$/m);
    });

    it('writes every screenshot into the ignored folder', () => {
      const tests = readdirSync(resolve(ROOT, 'test/browser'), { recursive: true })
        .filter((file) => file.endsWith('.js'));

      let count = 0;

      for (const file of tests) {
        for (const [ , target ] of read(`test/browser/${file}`).matchAll(/path:\s*'([^']+\.png)'/g)) {
          count++;

          // The path is relative to the test file under test/browser.
          assert.match(target, /^\.\.\/\.\.\/docs\/screenshots\//, `${file} writes ${target}`);
        }
      }

      assert.ok(count > 0, 'no screenshot test found');
      assert.match(read('demo/scripts/screenshots.mjs'), /'docs', 'screenshots', 'demo'/);
    });

    it('embeds no screenshot in a Markdown file', () => {
      const files = (TRACKED || [ 'README.md', ...readdirSync(resolve(ROOT, 'docs')).map((name) => `docs/${name}`) ])
        .filter((file) => file.endsWith('.md') && present(file));

      for (const file of files) {
        assert.doesNotMatch(read(file), /\]\([^)\s]*screenshots\/[^)]*\)/, `${file} links a file under screenshots/`);
        assert.doesNotMatch(read(file), /!\[[^\]]*\]\([^)]+\.(png|jpe?g|gif|webp)\)/i, `${file} embeds an image file`);
      }
    });

    for (const guide of [
      'canvas-counter.md',
      'canvas-markers.md',
      'demo.md',
      'findings-list.md',
      'host-renderers.md',
      'i18n.md',
      'properties-panel-adapter.md',
      'theming.md'
    ]) {

      it(`docs/${guide} links the hosted demo where a picture was`, () => {
        assert.ok(read(`docs/${guide}`).includes(`](${DEMO_URL}`), 'no link to the hosted demo');
      });
    }

    it('uploads the screenshots as artifacts in CI', () => {
      const workflow = read(`${WORKFLOWS}/validate.yml`);
      const uploads = [ ...workflow.matchAll(/uses: actions\/upload-artifact@[0-9a-f]{40} # v[\d.]+\n\s+with:\n\s+name: (\S+)\n\s+path: (\S+)/g) ]
        .map(([ , name, path ]) => ({ name, path }))
        .filter(({ name }) => name.startsWith('screenshots-'));

      assert.deepEqual(uploads, [
        { name: 'screenshots-demo', path: 'docs/screenshots/demo' },
        { name: 'screenshots-displays', path: 'docs/screenshots' }
      ]);

      assert.match(workflow, /npm --prefix demo run screenshots/);

      // The step for the `latest` set runs the browser tests with coverage.
      assert.match(
        workflow,
        /if: \$\{\{ matrix\.peers == 'latest' \}\}\n\s+run: npm run coverage\n\s+env:\n\s+VITE_BPD_SCREENSHOTS: '1'/
      );
    });

    it('describes the screenshots in the testing guide', () => {
      const guide = read('docs/testing.md');

      assert.match(guide, /^## Screenshots$/m);
      assert.ok(guide.includes('screenshots-demo') && guide.includes('screenshots-displays'));
    });
  });

  describe('fonts', () => {

    // Built from parts, so that this file does not name a font host itself.
    const FONT_HOSTS = [
      [ 'fonts', 'googleapis', 'com' ],
      [ 'fonts', 'gstatic', 'com' ],
      [ 'use', 'typekit', 'net' ],
      [ 'fonts', 'bunny', 'net' ],
      [ 'use', 'fontawesome', 'com' ],
      [ 'fonts', 'cdnfonts', 'com' ],
      [ 'rsms', 'me' ]
    ].map((parts) => parts.join('.'));

    it('names no font host in a tracked file', (t) => {
      if (!TRACKED) {
        return t.skip('not a git checkout');
      }

      for (const file of TRACKED.filter((name) => !BINARY.test(name) && present(name) && isFile(name))) {
        const text = read(file);

        for (const host of FONT_HOSTS) {
          assert.ok(!text.includes(host), `${file} names the font host ${host}`);
        }
      }
    });

    it('loads no font in the mockup and uses the default stack of bpmn-js', () => {
      const mockup = read('docs/mockups/editor-mockup.html');

      // `url(#arr)` points to a marker inside the inline SVG.
      assert.doesNotMatch(mockup, /<link\b|@import|@font-face|url\((?!#)/i);
      assert.doesNotMatch(mockup, /(src|href)="(https?:)?\/\//i);
      assert.match(mockup, /body\{[^}]*font-family:Arial,sans-serif;/);
      assert.doesNotMatch(mockup, /IBM Plex/);
    });

    it('loads no font in the demo and uses the default stack of bpmn-js', () => {
      const style = read('demo/src/style.css');

      assert.doesNotMatch(style, /@import|@font-face/);
      assert.match(style, /^\s*font-family: Arial, sans-serif;$/m);
      assert.deepEqual(style.match(/font-family:[^;]+;/g), [ 'font-family: Arial, sans-serif;' ]);
      assert.doesNotMatch(read('demo/index.html'), /<link[^>]+href="(https?:)?\/\//i);
    });

    it('takes the stack from the installed bpmn-js', () => {
      const css = read('node_modules/bpmn-js/dist/assets/bpmn-js.css');

      assert.match(css, /--bjs-font-family:\s*Arial, sans-serif;/);
    });

    it('invents no font token of the theme', () => {
      const theme = read('node_modules/@bpmn-io/theme/assets/theme.css');

      // The theme has no font token. A stylesheet that reads one would read nothing.
      assert.doesNotMatch(theme, /--bio-font/);
      assert.doesNotMatch(read('demo/src/style.css'), /--bio-font/);
    });
  });

  describe('lock file', () => {
    const lock = readJson('package-lock.json');

    it('is committed and not ignored', (t) => {
      assert.doesNotMatch(read('.gitignore'), /package-lock\.json/);

      if (!TRACKED) {
        return t.skip('not a git checkout');
      }

      assert.ok(TRACKED.includes('package-lock.json'), 'package-lock.json is not tracked');
    });

    it('describes this package and its demo workspace', () => {
      assert.equal(lock.lockfileVersion, 3);
      assert.equal(lock.name, pkg.name);
      assert.equal(lock.version, pkg.version);
      assert.equal(lock.packages[''].version, pkg.version);
      assert.deepEqual(lock.packages[''].workspaces, pkg.workspaces);
      assert.deepEqual(lock.packages[''].devDependencies, pkg.devDependencies);
      assert.deepEqual(lock.packages[''].peerDependencies, pkg.peerDependencies);
      assert.equal(lock.packages[''].dependencies, undefined);
      assert.ok(lock.packages.demo, 'the demo workspace is missing');
    });

    it('holds the latest set of the peer matrix', () => {
      const matrix = readJson('test/matrix.json');

      for (const [ name, versions ] of Object.entries({ ...matrix.peers, ...matrix.companions })) {
        if (versions.latest === undefined) {
          continue;
        }

        assert.equal(lock.packages[`node_modules/${name}`]?.version, versions.latest, name);
      }
    });

    it('resolves every package from the public npm registry', () => {
      const hosts = new Set(
        Object.values(lock.packages)
          .map((entry) => entry.resolved)
          .filter((resolved) => typeof resolved === 'string' && /^https?:/.test(resolved))
          .map((resolved) => new URL(resolved).host)
      );

      assert.deepEqual([ ...hosts ], [ 'registry.npmjs.org' ]);
    });

    it('is what every workflow installs', () => {
      for (const file of readdirSync(resolve(ROOT, WORKFLOWS))) {

        // The release workflow installs no package of the repository. Its npm
        // job only updates npm itself, without install scripts.
        const text = read(`${WORKFLOWS}/${file}`)
          .replace(/^\s*#.*$/gm, '')
          .replace(/npm install --global "npm@\^\$need" --ignore-scripts/g, '');

        if (file === 'release-please.yml') {
          assert.doesNotMatch(text, /npm (ci|install|i)\b/, file);
        }

        if (/npm (ci|install|i)\b/.test(text)) {
          assert.match(text, /run: npm ci --no-audit --no-fund/, file);
        }

        assert.doesNotMatch(text, /\bnpm (install|i)\b/, `${file} installs without the lock file`);
      }
    });

    it('still installs the pinned versions for the lowest set', () => {
      const workflow = read(`${WORKFLOWS}/validate.yml`);
      const ci = workflow.lastIndexOf('npm ci');
      const set = workflow.indexOf('npm run matrix:install -- ${{ matrix.peers }}');

      assert.ok(ci > -1 && set > ci, 'the peer set is not installed on top of the lock file');
      assert.match(read('tools/peer-matrix.mjs'), /'install', '--no-save'/);
    });
  });

  describe('GitHub Pages', () => {
    const workflow = read(`${WORKFLOWS}/pages.yml`);

    it('deploys the demo on a push to main and on demand', () => {
      assert.match(workflow, /^on:\n {2}push:\n {4}branches: \[main\]\n {2}workflow_dispatch:\n/m);
      assert.doesNotMatch(workflow, /pull_request|schedule/);
    });

    it('builds the demo for the path of the project site', () => {
      assert.match(workflow, /BASE_PATH: \/\$\{\{ github\.event\.repository\.name \}\}\//);
      assert.ok(DEMO_URL.endsWith(`/${pkg.name.split('/')[1]}/`));
    });

    it('is described as enabled', () => {
      assert.match(read('docs/demo.md'), /^## Hosted demo$/m);
      assert.ok(read('docs/demo.md').includes(`<${DEMO_URL}>`));

      for (const file of [
        'README.md',
        'demo/README.md',
        'docs/demo.md',
        'docs/arc42/07_deployment_view.md'
      ]) {
        assert.doesNotMatch(
          read(file).replace(/\s+/g, ' '),
          /Pages is not enabled|not published through GitHub Pages|Pages workflow stays manual/,
          `${file} still says that the demo is not hosted`
        );
      }
    });
  });

  describe('language', () => {

    it('keeps the German translation a copyable example outside the package', () => {
      assert.ok(existsSync(resolve(ROOT, 'examples/i18n/de.js')));
      assert.deepEqual(pkg.files, [ 'src', 'types' ]);
      assert.equal(Object.keys(pkg.exports).some((key) => /i18n|\/de\b/.test(key)), false);
    });
  });

  describe('record in docs/open-questions.md', () => {
    const FILE = 'docs/open-questions.md';
    const text = read(FILE);

    // The rows of the decision table: topic, decision and the place that
    // describes the result.
    const rows = [ ...text.matchAll(/^\| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm) ]
      .map(([ , topic, decision, place ]) => ({ topic, decision, place }))
      .filter(({ topic }) => topic !== 'Topic');

    // The anchor that GitHub gives a heading.
    const slug = (heading) => heading.toLowerCase().replace(/[^\w\- ]/g, '').replace(/ /g, '-');

    it('has the table of the decisions with their date', () => {
      assert.match(text, new RegExp(`^## Maintainer decisions of ${DECISION_DATE}$`, 'm'));

      const topics = rows.map((row) => row.topic);

      assert.equal(new Set(topics).size, topics.length, 'a topic is listed twice');

      for (const topic of [
        'Language',
        'GitHub Pages',
        'Screenshots',
        'Fonts',
        'Release check',
        'Copyright holder',
        'Registry',
        'Way to npmjs.com',
        'First version',
        'Release candidates and SemVer',
        'Lock file',
        'Peer ranges',
        'Matrix case c',
        'Visible behaviour',
        'API shape',
        'Default displays',
        'Severity icons',
        'Box around a panel message',
        'Order of the findings list'
      ]) {
        assert.ok(topics.includes(topic), topic);
      }
    });

    it('names for every decision a place that exists', () => {
      assert.ok(rows.length >= 19);

      for (const { topic, place } of rows) {
        const links = [ ...place.matchAll(/\]\(([^)#\s]+)(?:#([^)]+))?\)/g) ];

        assert.ok(links.length > 0, `${topic} has no link`);

        for (const [ , target, anchor ] of links) {
          const file = resolve(ROOT, 'docs', target);

          assert.ok(existsSync(file), `${topic}: ${target} does not exist`);

          if (anchor) {
            const anchors = [ ...readFileSync(file, 'utf8').matchAll(/^#{1,6} (.+)$/gm) ].map(([ , heading ]) => slug(heading));

            assert.ok(anchors.includes(anchor), `${topic}: ${target} has no heading for #${anchor}`);
          }
        }
      }
    });

    it('is a short page without open entries', () => {
      assert.ok(text.split(/\s+/).filter(Boolean).length <= 1000, 'the page has more than 1000 words');
      assert.doesNotMatch(text, /^- Status:/m);
      assert.doesNotMatch(text, /^### (?:I|\d+)-\d+ /m);
    });

    it('states the switch of the release check as the file holds it', () => {
      const { verify } = readJson('tools/release-gate.json');
      const row = rows.find(({ topic }) => topic === 'Release check');

      assert.match(row.decision, verify ? /which is on\./ : /which is off\./);
    });

    it('has no semicolon between clauses', () => {
      assert.doesNotMatch(text.replace(/`[^`]*`/g, ''), /;/);
    });
  });
});
