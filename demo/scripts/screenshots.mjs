// Check the states of the demo and write one screenshot per state.
//
//   node scripts/screenshots.mjs            check and write docs/screenshots/demo/*.png
//   node scripts/screenshots.mjs --check    check only, write nothing
//
// The script builds the demo, serves the build on localhost and opens every
// scenario in headless Chromium. Each state of the sketch (1 to 9) is checked
// in the BPMN tab and in the DMN tab. The exit code is the result.
//
// Run `npx playwright install chromium` once before the first run.

/* global console, setTimeout */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';
import { build, preview } from 'vite';

const demoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(demoDir, '..', 'docs', 'screenshots', 'demo');

const checkOnly = process.argv.includes('--check');

// The size of docs/mockups/editor-mockup.html.
const VIEWPORT = { width: 1280, height: 720 };

const TABS = [ 'bpmn', 'dmn' ];

const SCENARIOS = [ 'all', '1', '2', '3', '4', '5', '6', '7', '8', '9' ];

// Every text of a finding must be recognisable as synthetic.
const SYNTHETIC = /synthetic|DEMO-|example\.org|demo:/;

const GROUP = '[data-group-id="group-demo-terminology"]';

const entry = (id) => `[data-entry-id="${id}"]`;

class CheckError extends Error {}

function assert(condition, message) {
  if (!condition) {
    throw new CheckError(message);
  }
}

// Wait until a condition holds. The panel renders asynchronously.
async function poll(condition, describe, timeout = 5000) {
  const start = Date.now();

  while (!(await condition())) {
    if (Date.now() - start > timeout) {
      throw new CheckError(await describe());
    }

    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

async function text(page, selector) {
  const locator = page.locator(selector).first();

  assert(await locator.count(), `"${selector}" is missing`);

  return (await locator.textContent()) || '';
}

async function assertText(page, selector, pattern) {
  const content = await text(page, selector);

  assert(pattern.test(content), `"${selector}" shows "${content.trim()}", expected ${pattern}`);
}

async function assertVisible(page, selector) {
  const locator = page.locator(selector).first();

  assert(await locator.count(), `"${selector}" is missing`);
  assert(await locator.isVisible(), `"${selector}" is not visible`);
}

async function assertAbsent(page, selector) {
  assert(await page.locator(selector).count() === 0, `"${selector}" must not show`);
}

// The banner of sketch number 1.
async function checkBanner(page) {
  await assertVisible(page, '#demo-banner .bpd-notice');
  await assertText(page, '#demo-banner .bpd-notice__text', /tx\.example\.org is unreachable \(synthetic\)/);
  await assertText(page, '#demo-banner .bpd-notice__action', /^Retry$/);

  assert(await page.locator('#demo-banner .bpd-notice').count() === 1, 'more than one banner shows');
  assert(await page.locator('#demo-banner [role="status"]').count() === 1, 'the warning banner needs role="status"');
}

// The toast of sketch number 9.
async function checkToast(page) {
  await assertVisible(page, '#demo-canvas .bpd-toast .bpd-notice');
  await assertText(page, '#demo-canvas .bpd-toast .bpd-notice__text', /Import finished with 1 warning/);
  await assertText(page, '#demo-canvas .bpd-toast', /demo:foo/);
  await assertText(page, '#demo-canvas .bpd-toast .bpd-notice__action', /^Show in findings list$/);

  assert(await page.locator('#demo-canvas .bpd-toast .bpd-notice__action').count() === 1, 'the toast has one action');
  assert(await page.locator('#demo-canvas .bpd-toast[role="status"], #demo-canvas .bpd-toast [role="status"]').count() > 0,
    'the toast needs role="status"');
}

async function checkPanelEntry(page, entryId, severity, pattern) {
  const selector = `#demo-panel ${entry(entryId)} .bio-properties-panel-${severity}`;

  await assertVisible(page, selector);
  await assertText(page, selector, pattern);
}

const CHECKS = {
  async 1(page) {
    await checkBanner(page);
    await assertAbsent(page, '.bpd-toast .bpd-notice');
  },

  async 2(page) {
    await assertVisible(page, '#demo-canvas .bpd-marker--open .bpd-marker__items');

    const label = await page.locator('#demo-canvas .bpd-marker--open button').first().getAttribute('aria-label');

    assert(/1 error, 1 warning/.test(label || ''), `the marker is labelled "${label}"`);

    await assertText(page, '#demo-canvas .bpd-marker--open .bpd-marker__items', /synthetic rule/);
    await assertText(page, '#demo-canvas .bpd-marker--open .bpd-marker__items', /DEMO-042 is inactive/);

    // The second element has a hint only. Its marker stays closed.
    assert(await page.locator('#demo-canvas .bpd-marker').count() === 2, 'two elements carry a marker');
  },

  async 3(page) {
    await assertVisible(page, '#demo-canvas .bpd-counter__button');
    await assertText(page, '#demo-canvas .bpd-counter__text', /1 error, \d warnings, 1 info/);

    const pressed = await page.locator('#demo-canvas .bpd-counter__button').getAttribute('aria-pressed');

    assert(pressed === 'true', 'the counter shows that the markers are on');
    assert(await page.locator('#demo-canvas .bpd-counter__button').evaluate((node) => node.matches(':focus')),
      'the counter has the focus');
  },

  async 4(page) {
    await assertVisible(page, `#demo-panel ${GROUP} .bio-properties-panel-dot--error`);

    // The group is closed. The badge is the only sign of the findings.
    assert(await page.locator(`#demo-panel ${GROUP} .bio-properties-panel-group-entries.open`).count() === 0,
      'the group is closed');
  },

  async 5(page) {
    await checkPanelEntry(page, 'demo-annotation-id', 'error', /requires a non-empty "demo:annotationId" \(synthetic rule\)/);
    await assertVisible(page, `#demo-panel ${GROUP} .bio-properties-panel-dot--error`);
  },

  async 6(page) {
    await checkPanelEntry(page, 'demo-coding', 'warning', /DEMO-042 is inactive on tx\.example\.org \(synthetic\)\. \(checked at 10:42/);

    const actions = page.locator(`#demo-panel ${entry('demo-coding')} button`, { hasText: 'Use successor DEMO-043' });

    assert(await actions.count() === 1, 'the warning has exactly one action');
  },

  async 7(page) {
    await checkPanelEntry(page, 'demo-search', 'info', /tx\.example\.org is unreachable \(synthetic\)/);
    await checkBanner(page);

    // The hint is no finding. The list still shows the cause once.
    assert(await page.locator('#demo-findings [data-finding-key="network:tx.example.org"]').count() === 1,
      'the findings list shows the finding about the server once');

    // The action stays at the banner.
    assert(await page.locator(`#demo-panel ${entry('demo-search')} button`, { hasText: 'Retry' }).count() === 0,
      'the hint carries no action');
  },

  async 8(page, tab) {
    await assertVisible(page, '#demo-findings .bpd-list');

    const rows = page.locator('#demo-findings [data-finding-key]');
    const count = await rows.count();

    assert(count >= 5, `the findings list shows ${count} rows, expected at least 5`);

    for (const message of await rows.allTextContents()) {
      assert(SYNTHETIC.test(message), `the row "${message}" is not recognisable as synthetic`);
    }

    await assertVisible(page, '#demo-findings [role="status"]');

    if (tab === 'bpmn') {

      // The activated row selected the element and opened its entry.
      await assertVisible(page, '#demo-findings [aria-current="true"]');
      await assertText(page, '#demo-panel .bio-properties-panel-header-label', /Record staging \(synthetic\)/);
      await checkPanelEntry(page, 'demo-annotation-id', 'error', /synthetic rule/);
    } else {

      // The activated row opened the decision table of the finding.
      await assertVisible(page, '#demo-canvas .dmn-decision-table-container');
      await assertText(page, '#demo-canvas .dmn-decision-table-container', /Derive staging \(synthetic\)/);
    }
  },

  async 9(page) {
    await checkToast(page);
    await assertAbsent(page, '#demo-banner .bpd-notice');
  },

  async all(page) {
    await checkBanner(page);
    await checkToast(page);
    await assertVisible(page, '#demo-canvas .bpd-marker');
    await assertVisible(page, '#demo-canvas .bpd-counter__button');
    await assertVisible(page, '#demo-findings .bpd-list');
    await assertVisible(page, `#demo-panel ${GROUP} .bio-properties-panel-dot--error`);
    await checkPanelEntry(page, 'demo-annotation-id', 'error', /synthetic rule/);
    await checkPanelEntry(page, 'demo-coding', 'warning', /DEMO-042 is inactive/);
    await checkPanelEntry(page, 'demo-search', 'info', /tx\.example\.org is unreachable/);
  }
};

// What the single action of a state does. These checks run after the
// screenshot, because they change the state.
const ACTIONS = {
  async 1(page) {
    await page.locator('#demo-banner .bpd-notice__action').click();

    await page.waitForSelector('#demo-banner .bpd-notice', { state: 'detached' });

    assert(await page.locator('#demo-findings [data-finding-key]').count() === 0,
      '"Retry" resolves the finding about the server');
  },

  async 3(page) {
    await page.locator('#demo-canvas .bpd-counter__button').click();

    const pressed = await page.locator('#demo-canvas .bpd-counter__button').getAttribute('aria-pressed');

    assert(pressed === 'false', 'the counter hides the markers');
    assert(!(await page.locator('#demo-canvas .bpd-marker').first().isVisible()), 'the markers are hidden');
  },

  async 6(page) {
    const coding = `#demo-panel ${entry('demo-coding')}`;

    await page.locator(`${coding} button`, { hasText: 'Use successor DEMO-043' }).click();

    await page.waitForSelector(`${coding} .bio-properties-panel-warning`, { state: 'detached' });

    // The field shows the new value after the panel rendered again.
    const input = page.locator(`${coding} input`);

    await poll(async () => await input.inputValue() === 'DEMO-043',
      async () => `the field shows "${await input.inputValue()}", expected DEMO-043`);
    assert(await page.locator('#demo-findings [data-finding-key]').count() === 0,
      'the successor resolves the warning');
  },

  async 9(page) {
    await page.locator('#demo-canvas .bpd-toast .bpd-notice__action').click();

    const source = await page.locator('#demo-findings select').inputValue();

    assert(source === 'import', `the findings list filters by "${source}", expected the source "import"`);
  }
};

const ready = (page, tab, scenario) =>
  page.waitForSelector(`body[data-demo-ready="${tab}:${scenario}"]`, { timeout: 30000 });

const activeId = (page) => page.evaluate('document.activeElement && document.activeElement.id');

// How the shell behaves when a user operates it. These checks write no
// screenshot.
const INTERACTIONS = {

  // The findings are produced from the diagram. They are not fixed.
  async 'no findings, then an edit produces one'(page, tab, base) {
    await page.goto(`${base}?tab=${tab}&scenario=clean`);
    await ready(page, tab, 'clean');

    const rows = page.locator('#demo-findings [data-finding-key]');

    assert(await rows.count() === 0, 'the scenario "No findings" shows findings');

    await assertAbsent(page, '#demo-banner .bpd-notice');
    await assertAbsent(page, '.bpd-toast .bpd-notice');
    await assertAbsent(page, '#demo-canvas .bpd-marker');

    await page.locator(`#demo-panel ${entry('demo-coding')} input`).fill('DEMO-042');

    await poll(async () => await rows.count() === 1,
      async () => `the edit produced ${await rows.count()} findings, expected 1`);
    await assertText(page, '#demo-findings [data-finding-key]', /DEMO-042 is inactive/);
    await assertVisible(page, '#demo-canvas .bpd-marker');
  },

  // WCAG 2.2, 3.2.2 On Input: a change of the scenario or of the tab leaves
  // the focus at the control.
  async 'the shell controls keep the focus'(page, tab, base) {
    const other = tab === 'bpmn' ? 'dmn' : 'bpmn';

    await page.goto(`${base}?tab=${tab}&scenario=1`);
    await ready(page, tab, '1');

    await page.locator('#demo-scenario').focus();
    await page.selectOption('#demo-scenario', '2');
    await ready(page, tab, '2');

    assert(await activeId(page) === 'demo-scenario', 'the scenario control lost the focus');

    // The state still shows. The list of the marker is open.
    await assertVisible(page, '#demo-canvas .bpd-marker--open .bpd-marker__items');

    await page.selectOption('#demo-scenario', '8');
    await ready(page, tab, '8');

    assert(await activeId(page) === 'demo-scenario', 'the scenario control lost the focus to the findings list');

    await page.selectOption('#demo-scenario', '3');
    await ready(page, tab, '3');

    await page.locator(`#demo-tab-${tab}`).focus();
    await page.keyboard.press('ArrowRight');
    await ready(page, other, '3');

    assert(await activeId(page) === `demo-tab-${other}`, 'the arrow key did not leave the focus at the other tab');
    assert(await page.locator(`#demo-tab-${other}`).getAttribute('aria-selected') === 'true', 'the other tab is selected');
  },

  // A scenario that is replaced at once must not break the editor of the
  // earlier one. The caller fails on every page error.
  async 'fast changes of the scenario'(page, tab, base) {
    await page.goto(`${base}?tab=${tab}&scenario=clean`);
    await ready(page, tab, 'clean');

    for (const scenario of [ '1', '2', '3', '8', '9', 'all', '4' ]) {
      await page.selectOption('#demo-scenario', scenario);
      await new Promise((resolve) => setTimeout(resolve, 15));
    }

    await ready(page, tab, '4');
    await new Promise((resolve) => setTimeout(resolve, 300));

    await CHECKS[4](page, tab);

    assert(await page.locator('#demo-canvas .bjs-container, #demo-canvas .dmn-js-parent').count() === 1,
      'exactly one editor is mounted');
    assert(await page.locator('#demo-findings .bpd-list').count() === 1, 'exactly one findings list is mounted');
  }
};

function fileName(tab, scenario) {
  return scenario === 'all' ? `${tab}-all-states.png` : `${tab}-state-${scenario}.png`;
}

async function run() {
  await build({ root: demoDir, logLevel: 'warn' });

  const server = await preview({ root: demoDir, logLevel: 'warn', preview: { host: '127.0.0.1', port: 4319 } });
  const base = server.resolvedUrls.local[0];

  const browser = await chromium.launch();

  const failures = [];

  try {
    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: 1,
      locale: 'en-GB',
      reducedMotion: 'reduce'
    });

    const page = await context.newPage();

    // The demo must load nothing from another host.
    const foreign = new Set();

    await page.route('**/*', (route) => {
      const url = route.request().url();

      if (url.startsWith(base) || url.startsWith('data:') || url.startsWith('blob:')) {
        return route.continue();
      }

      foreign.add(url);

      return route.abort();
    });

    const problems = [];

    page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') {
        problems.push(`console error: ${message.text()}`);
      }
    });

    if (!checkOnly) {
      await mkdir(outDir, { recursive: true });
    }

    for (const tab of TABS) {
      for (const scenario of SCENARIOS) {
        const name = `${tab} ${scenario}`;

        problems.length = 0;

        try {
          await page.goto(`${base}?tab=${tab}&scenario=${scenario}`);
          await page.waitForSelector(`body[data-demo-ready="${tab}:${scenario}"]`, { timeout: 30000 });

          await CHECKS[scenario](page, tab);

          // The screenshot shows the state before its action runs.
          if (!checkOnly) {
            await page.screenshot({ path: path.join(outDir, fileName(tab, scenario)) });
          }

          if (ACTIONS[scenario]) {
            await ACTIONS[scenario](page, tab);
          }

          assert(problems.length === 0, problems.join(' | '));

          console.log(`ok       ${name}`);
        } catch (error) {
          failures.push(`${name}: ${error.message}`);

          console.log(`FAILED   ${name}: ${error.message}`);
        }
      }
    }

    for (const tab of TABS) {
      for (const [ title, interaction ] of Object.entries(INTERACTIONS)) {
        const name = `${tab} ${title}`;

        problems.length = 0;

        try {
          await interaction(page, tab, base);

          assert(problems.length === 0, problems.join(' | '));

          console.log(`ok       ${name}`);
        } catch (error) {
          failures.push(`${name}: ${error.message}`);

          console.log(`FAILED   ${name}: ${error.message}`);
        }
      }
    }

    if (foreign.size) {
      failures.push(`the demo requested other hosts: ${[ ...foreign ].join(', ')}`);
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.httpServer.close(resolve));
  }

  if (failures.length) {
    console.error(`\n${failures.length} problem(s):\n - ${failures.join('\n - ')}`);

    process.exitCode = 1;

    return;
  }

  console.log(checkOnly
    ? '\nEvery state of the demo shows.'
    : `\nEvery state of the demo shows. Screenshots: ${path.relative(process.cwd(), outDir)}`);
}

run().catch((error) => {
  console.error(error);

  process.exitCode = 1;
});
