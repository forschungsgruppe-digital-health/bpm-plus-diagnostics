// Guards for the architecture documentation (issue #2).
//
// The arc42 skeleton and the ADRs 0002 to 0009 fix the contract, the panel
// ownership model, the names, the lint report on findings, the theme tokens,
// the DMN coordinator, the package boundary and the stylesheet for the panel.
// These tests keep their structure intact. The maintainer accepted the ADRs on 2026-12-22 (issue #46).
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';

import { ROOT, pkg } from './helpers.mjs';

const read = (file) => readFileSync(resolve(ROOT, file), 'utf8');

const ARC42_SECTIONS = [
  'Introduction and goals',
  'Architecture constraints',
  'Context and scope',
  'Solution strategy',
  'Building block view',
  'Runtime view',
  'Deployment view',
  'Crosscutting concepts',
  'Architecture decisions',
  'Quality requirements',
  'Risks and technical debt',
  'Glossary'
];

const ADRS = {
  '0002': 'docs/adr/0002-finding-contract.md',
  '0003': 'docs/adr/0003-panel-ownership-and-compatibility-modes.md',
  '0004': 'docs/adr/0004-name-scope-and-naming-conventions.md',
  '0005': 'docs/adr/0005-lint-report-on-findings.md',
  '0006': 'docs/adr/0006-theme-tokens-through-fallbacks.md',
  '0007': 'docs/adr/0007-dmn-coordinator-on-manager-level.md',
  '0008': 'docs/adr/0008-own-package-and-host-render-hook.md',
  '0009': 'docs/adr/0009-stylesheet-for-the-properties-panel.md'
};

// The day on which the maintainer accepted the ADRs 0002 to 0009.
const ACCEPTED_ON = '2026-12-22';

const arc42Files = readdirSync(resolve(ROOT, 'docs/arc42')).map((file) => `docs/arc42/${file}`);

const headings = (text, level) => [ ...text.matchAll(new RegExp(`^${level} (.+)$`, 'gm')) ].map((match) => match[1]);

// Text without fenced code blocks, inline code and URLs.
const prose = (text) => text
  .replace(/```[\s\S]*?```/g, '')
  .replace(/`[^`\n]*`/g, '')
  .replace(/https?:\/\/[^\s)]+/g, '');

/**
 * The text of one `##` or `###` section, up to the next heading of the same
 * or a higher level.
 */
function section(text, heading) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^#{2,3} /.test(line) && line.includes(heading));

  assert.notEqual(start, -1, `missing section "${heading}"`);

  const level = lines[start].match(/^#+/)[0].length;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => new RegExp(`^#{1,${level}} `).test(line));

  return rest.slice(0, end === -1 ? rest.length : end).join('\n');
}

describe('docs', () => {

  describe('arc42', () => {

    ARC42_SECTIONS.forEach((title, index) => {
      const number = index + 1;
      const prefix = `${String(number).padStart(2, '0')}_`;

      it(`has section ${number} "${title}"`, () => {
        const files = arc42Files.filter((file) => file.startsWith(`docs/arc42/${prefix}`));

        assert.equal(files.length, 1, `expected one file ${prefix}*.md`);
        assert.equal(headings(read(files[0]), '#')[0], `${number}. ${title}`);
      });
    });

    it('links every section from the index', () => {
      const index = read('docs/arc42/README.md');

      for (const file of arc42Files.filter((name) => !name.endsWith('README.md'))) {
        assert.ok(index.includes(`](${file.slice('docs/arc42/'.length)})`), `index does not link ${file}`);
      }
    });

    it('lists every ADR in section 9', () => {
      const decisions = read('docs/arc42/09_architecture_decisions.md');

      for (const file of readdirSync(resolve(ROOT, 'docs/adr')).filter((name) => /^\d{4}-/.test(name))) {
        assert.ok(decisions.includes(`](../adr/${file})`), `section 9 does not link ${file}`);
      }
    });

    it('lists every ADR in section 9 with its status, and all of them as accepted', () => {
      const decisions = read('docs/arc42/09_architecture_decisions.md');
      const files = readdirSync(resolve(ROOT, 'docs/adr')).filter((name) => /^\d{4}-/.test(name));

      assert.ok(files.length >= 9);

      for (const file of files) {
        const number = file.slice(0, 4);
        const row = decisions.split('\n').find((line) => line.startsWith(`| [${number}](../adr/${file}) |`));

        assert.ok(row, `section 9 has no row for ADR-${number}`);

        const [ , , title, status ] = row.split('|').map((cell) => cell.trim());
        const text = read(`docs/adr/${file}`);

        assert.equal(`# ADR-${number}: ${title}`, text.split('\n')[0], `title of ADR-${number}`);
        assert.equal(status, text.match(/^- \*\*Status:\*\* (.+)$/m)[1], `status of ADR-${number}`);
        assert.equal(status, 'accepted', `ADR-${number}`);
      }

      assert.doesNotMatch(section(decisions, '9.1 Index'), /\| proposed \|/);
      assert.match(section(decisions, '9.1 Index'), /accepted ADR-0002 to ADR-0007 on 2026-12-22/);
    });
  });

  describe('ADRs', () => {
    const templateHeadings = headings(read('docs/adr/TEMPLATE.md'), '##');

    for (const [ number, file ] of Object.entries(ADRS)) {

      it(`ADR-${number} follows the template`, () => {
        const text = read(file);

        assert.match(text, new RegExp(`^# ADR-${number}: .+\\n`));
        assert.match(text, /^- \*\*Status:\*\* (proposed|accepted|superseded by ADR-\d{4})$/m);
        assert.match(text, /^- \*\*Date:\*\* \d{4}-\d{2}-\d{2}/m);
        assert.match(text, /^- \*\*Deciders:\*\* .+$/m);
        assert.deepEqual(headings(text, '##'), templateHeadings);
        assert.match(section(text, 'Decision'), /\bWe will\b|^### /m);
      });
    }

    for (const [ number, file ] of Object.entries(ADRS)) {

      it(`ADR-${number} is accepted with the date of the decision and without a pending decider`, () => {
        const text = read(file);

        assert.match(text, /^- \*\*Status:\*\* accepted$/m);
        assert.match(text, new RegExp(`^- \\*\\*Date:\\*\\* ${ACCEPTED_ON}(, proposed \\d{4}-\\d{2}-\\d{2})?$`, 'm'));
        assert.match(text, /^- \*\*Deciders:\*\* the maintainer$/m);
        assert.doesNotMatch(text.split('\n## ')[0], /pending/);
      });
    }

    it('ADR-0001 stays accepted', () => {
      assert.match(read('docs/adr/0001-versioning-and-release-please.md'), /^- \*\*Status:\*\* accepted$/m);
    });

    it('ADR-0008 records the package boundary against the terminology ADR-0005', () => {
      const text = read(ADRS['0008']);
      const boundary = section(text, 'Package boundary');

      assert.ok(boundary.includes(`\`${pkg.name}\``));
      assert.match(boundary, /not a module of `bpmn-extension-medical-terminology`/);
      assert.match(boundary, /deviates from the terminology ADR-0005 on purpose/);

      const context = section(text, 'Context');

      assert.ok(context.includes(
        'bpmn-extension-medical-terminology/blob/a7383fd726d367017ef95c3e56b60fcf7441588c/docs/adr/' +
        '0005-finding-contract-and-diagnostics-aggregator.md'
      ));
      assert.match(context, /"rejected for now"/);
      assert.match(context, /The maintainer decided on 2026-12-22/);
    });

    it('ADR-0008 names both registries, and ADR-0004 refers to it', () => {
      const registries = section(read(ADRS['0008']), 'Registries');

      assert.match(registries, /published to GitHub Packages and to npmjs\.com/);
      assert.match(registries, /Only the release workflow publishes/);

      assert.ok(section(read(ADRS['0004']), 'Package naming convention').includes(`](${ADRS['0008'].split('/').pop()})`));
      assert.ok(read(ADRS['0002']).includes(`](${ADRS['0008'].split('/').pop()})`));
    });

    it('ADR-0008 describes the render hook that the host renderers implement', async () => {
      const hook = section(read(ADRS['0008']), 'Hook into the host renderers');

      for (const name of [ '`createBanner`', '`createImportToast`', '`render`', '`translate`', '`close`', '`console.error`' ]) {
        assert.ok(hook.includes(name), `missing ${name}`);
      }

      assert.match(hook, /adjust the default notice, replace it or\s+suppress it/);
      assert.match(hook, /Without a hook the output is unchanged/);
      assert.ok(hook.includes('](../host-renderers.md)'));

      const host = await import('../src/host/index.js');

      assert.equal(typeof host.createBanner, 'function');
      assert.equal(typeof host.createImportToast, 'function');
      assert.match(read('types/host.d.ts'), /render\?: BannerRenderHook \| null;/);
      assert.match(read('types/host.d.ts'), /render\?: ImportToastRenderHook \| null;/);
    });

    it('ADR-0009 describes the exception that the style check allows, and the rule refers to it', async () => {
      const { FOREIGN_SELECTORS } = await import('../tools/check-styles.mjs');
      const text = read(ADRS['0009']);
      const [ selectors ] = Object.values(FOREIGN_SELECTORS);
      const reference = `](${ADRS['0009'].split('/').pop()})`;

      assert.ok(section(text, 'Decision').includes('`./properties-panel/properties-panel.css`'));
      assert.ok(section(text, 'Selectors').includes('`FOREIGN_SELECTORS` in `tools/check-styles.mjs`'));
      assert.equal(selectors.length, 15);
      assert.match(section(text, 'Selectors'), /lists the fifteen selectors/);

      assert.ok(section(read(ADRS['0004']), '4. Rules for further names').includes(reference));
      assert.ok(read(ADRS['0006']).includes(reference));
    });

    it('ADR-0002 contains the Severity, Scope and Finding typedefs', () => {
      const text = read(ADRS['0002']);
      const block = text.match(/```js\n([\s\S]*?)```/);

      assert.ok(block, 'missing js code block');

      const typedefs = block[1];

      assert.match(typedefs, /@typedef \{'error' \| 'warning' \| 'info'\} Severity/);
      assert.match(typedefs, /@typedef \{[\s\S]*?\} Scope/);
      assert.match(typedefs, /@typedef \{Object\} Finding/);

      for (const type of [ 'entry', 'element', 'diagram', 'application' ]) {
        assert.ok(typedefs.includes(`type: '${type}'`), `missing scope type ${type}`);
      }

      for (const property of [
        '{string} key',
        '{string} source',
        '{Severity} severity',
        '{Scope} scope',
        '{string} message',
        '{string} [detail]',
        '[action]',
        '{number} [checkedAt]'
      ]) {
        assert.ok(typedefs.includes(`@property ${property}`) || typedefs.includes(property), `missing ${property}`);
      }
    });

    it('ADR-0002 requires an ADR for contract extensions', () => {
      assert.match(section(read(ADRS['0002']), 'Change control'), /extension of the contract requires an ADR/);
    });

    it('ADR-0003 describes the handling of foreign setErrors and setDiagnostics events', () => {
      const text = read(ADRS['0003']);
      const handling = section(text, 'Handling of foreign events');

      assert.ok(handling.includes('`propertiesPanel.setErrors`'));
      assert.ok(handling.includes('`propertiesPanel.setDiagnostics`'));
      assert.ok(handling.includes('`external`'));
      assert.match(handling, /echo/);
      assert.match(handling, /stops the propagation/);
      assert.match(handling, /merged map/);

      assert.match(section(text, 'Mode `owner`'), /only sender/);
      assert.match(section(text, 'Mode `consumer`'), /sends no `propertiesPanel\.setDiagnostics`/);
    });

    it('ADR-0003 describes loop prevention', () => {
      const loop = section(read(ADRS['0003']), 'Loop prevention');

      assert.ok(loop.includes('`bpmPlusDiagnostics: true`'));
      assert.match(loop, /ignores events with\s+this marker/);
      assert.match(loop, /re-entrancy guard/);
    });

    it('ADR-0003 describes the fallback for panels without setDiagnostics', () => {
      const fallback = section(read(ADRS['0003']), 'Panels without `setDiagnostics`');

      assert.ok(fallback.includes('`propertiesPanel.setErrors`'));
      assert.ok(fallback.includes('`propertiesPanel.getEntryId`'));
    });

    it('ADR-0003 describes the legacy setErrors fallback of the channel auto', () => {
      const text = read(ADRS['0003']);
      const fallback = section(text, 'Panels without `setDiagnostics`');

      assert.match(fallback, /legacy `setErrors` fallback/);
      assert.match(fallback, /sends `propertiesPanel\.setErrors` first/);
      assert.match(fallback, /sends `propertiesPanel\.setDiagnostics` second/);

      for (const channel of [ 'auto', 'diagnostics', 'errors' ]) {
        assert.ok(fallback.includes(`\`${channel}\``), `missing channel ${channel}`);
      }

      assert.doesNotMatch(text, /not tested yet/);
    });

    it('the channels of ADR-0003 are the channels of the panel adapter', async () => {
      const { PANEL_CHANNELS } = await import('../src/properties-panel/index.js');

      assert.deepEqual(Object.values(PANEL_CHANNELS).sort(), [ 'auto', 'diagnostics', 'errors' ]);
    });

    it('ADR-0004 fixes the names inside the editor', () => {
      const names = section(read(ADRS['0004']), 'Names inside the editor');

      for (const [ kind, name ] of [
        [ 'Core service', 'bpmPlusDiagnostics' ],
        [ 'Change event', 'bpmPlusDiagnostics.changed' ],
        [ 'Notify event', 'bpmPlusDiagnostics.notify' ],
        [ 'Overlay type', 'bpd-marker' ],
        [ 'CSS class prefix', 'bpd-' ],
        [ 'Editor action', 'toggleBpmPlusDiagnosticsMarkers' ]
      ]) {
        assert.ok(names.includes(`| ${kind} | \`${name}\` |`), `missing ${kind} ${name}`);
      }
    });

    it('ADR-0004 fixes the package name and the scope without CMMN', () => {
      const text = read(ADRS['0004']);

      assert.ok(section(text, 'Package name and scope').includes('CMMN is out of scope'));
      assert.ok(section(text, 'Package naming convention').includes('`ALLOWED_NAMES`'));
    });
  });

  describe('open questions', () => {
    const text = read('docs/open-questions.md');

    it('has one section per issue of the milestones M0 to M4', () => {
      const sections = headings(text, '##');

      for (let issue = 1; issue <= 17; issue++) {
        assert.ok(sections.some((heading) => heading.startsWith(`Issue #${issue}:`)), `missing issue #${issue}`);
      }
    });

    it('gives every question a default', () => {

      // A question starts with its id, for example "### 7-1 ". The section of
      // the maintainer decisions has subsections without an id.
      const questions = text.split(/^### (?=(?:I|\d+)-\d+ )/m).slice(1);

      assert.ok(questions.length > 60);

      for (const question of questions) {
        const title = question.split('\n')[0];
        const body = question.split(/^## /m)[0];

        if (/not a choice/.test(body)) {
          continue;
        }

        assert.match(body, /^- Options:$/m, title);
        assert.match(body, /^- Default taken: /m, title);
      }
    });

    it('numbers every question once', () => {
      const ids = headings(text, '###').map((heading) => heading.split(' ')[0]);

      assert.equal(new Set(ids).size, ids.length);
    });
  });

  describe('upstream verification', () => {
    const text = read('docs/upstream-verification.md');
    const matrix = JSON.parse(read('test/matrix.json'));

    it('lists the peer ranges and the tested versions of package.json and the matrix', () => {
      const table = section(text, 'State of `package.json` and the tested baseline');
      const rows = new Map(
        [ ...table.matchAll(/^\| ([^|`]+) \| `([^`]+)` \| ([\d.]+) \| ([\d.]+) \|$/gm) ]
          .map(([ , peer, range, lowest, latest ]) => [ peer.trim(), { range, lowest, latest } ])
      );

      assert.deepEqual([ ...rows.keys() ].sort(), Object.keys(pkg.peerDependencies).sort());

      for (const [ peer, row ] of rows) {
        assert.equal(row.range, pkg.peerDependencies[peer], peer);
        assert.equal(row.lowest, matrix.peers[peer].lowest, peer);
        assert.equal(row.latest, matrix.peers[peer].latest, peer);
        assert.equal(row.range, `>=${row.lowest}`, peer);
      }
    });

    it('records the ids companion of the lowest set', () => {
      assert.equal(matrix.companions.ids.lowest, '1.0.5');
      assert.match(section(text, '`dmn-js` 17.5.0'), /`ids` 1\.0\.5 as a companion/);
      assert.match(text, /^\| D19 \| Undeclared `ids` dependency \|/m);
      assert.ok(read('docs/testing.md').includes('](upstream-verification.md)'));
    });
  });

  describe('guides', () => {
    const adrFiles = readdirSync(resolve(ROOT, 'docs/adr')).filter((name) => /^\d{4}-/.test(name));
    const guides = [
      'README.md',
      ...readdirSync(resolve(ROOT, 'docs')).filter((name) => name.endsWith('.md')).map((name) => `docs/${name}`)
    ];

    // Links into other repositories may name foreign ADRs.
    const withoutForeignLinks = (text) => text.replace(/\[[^\]]*\]\(https?:[^)]*\)/g, '');

    for (const file of guides) {

      it(`${file} links every ADR that it names`, () => {
        const text = withoutForeignLinks(read(file));
        const numbers = new Set([ ...text.matchAll(/\bADR-(\d{4})\b/g) ].map((match) => match[1]));

        for (const number of numbers) {
          const adr = adrFiles.find((name) => name.startsWith(`${number}-`));

          assert.ok(adr, `${file} names ADR-${number}, which does not exist`);
          assert.ok(text.includes(`adr/${adr})`), `${file} names ADR-${number} without a link to ${adr}`);
        }
      });

      it(`${file} has only relative links that resolve`, () => {
        const text = read(file).replace(/```[\s\S]*?```/g, '');

        for (const [ , target ] of text.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {

          if (/^(https?|mailto):/.test(target)) {
            continue;
          }

          assert.ok(existsSync(resolve(ROOT, dirname(file), target)), `${file} -> ${target}`);
        }
      });
    }
  });

  describe('style', () => {
    const files = [ ...arc42Files, ...Object.values(ADRS) ];

    for (const file of files) {

      it(`${file} has only relative links that resolve`, () => {
        for (const [ , target ] of read(file).matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {

          if (/^https?:/.test(target)) {
            continue;
          }

          assert.ok(existsSync(resolve(ROOT, dirname(file), target)), `${file} -> ${target}`);
        }
      });

      it(`${file} has no semicolon between clauses`, () => {
        assert.doesNotMatch(prose(read(file)), /;/);
      });
    }
  });
});
