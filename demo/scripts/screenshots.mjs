// Check the states of the demo and write one screenshot per state.
//
//   node scripts/screenshots.mjs                  check and write docs/screenshots/demo/*.png
//   node scripts/screenshots.mjs --check          check only, write nothing
//   node scripts/screenshots.mjs --check --url http://localhost:8080/
//                                                 check a demo that is served already
//
// The script builds the demo, serves the build on localhost and opens every
// scenario in headless Chromium. Each state of the sketch (1 to 9) is checked
// in the BPMN tab and in the DMN tab. So are the recommended set of displays
// and the controls of the shell: "Precedence", "Host rendering", the six display
// switches and the start state of the list. The exit code is the result.
//
// With `--url` the script builds and serves nothing. It checks the demo at
// that address, for example the Docker container of docs/demo.md. The
// environment variable DEMO_URL does the same.
//
// Run `npx playwright install chromium` once before the first run.

/* global URL, console, fetch, setTimeout */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';
import { build, preview } from 'vite';

import { ELEMENTS } from '../src/data.js';

const demoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(demoDir, '..', 'docs', 'screenshots', 'demo');

const checkOnly = process.argv.includes('--check');

/**
 * The address of a demo that is served already, or null.
 *
 * @return {string | null} the address with a trailing slash
 */
function servedUrl() {
  const index = process.argv.indexOf('--url');

  const value = index === -1 ? process.env.DEMO_URL : process.argv[index + 1];

  if (index !== -1 && (!value || value.startsWith('--'))) {
    throw new Error('--url needs an address, for example --url http://localhost:8080/');
  }

  if (!value) {
    return null;
  }

  const url = new URL(value);

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`"${value}" is no http address`);
  }

  // The scenarios are query parameters of the page itself.
  url.search = '';
  url.hash = '';

  if (!url.pathname.endsWith('/')) {
    url.pathname += '/';
  }

  return url.href;
}

// The size of docs/mockups/editor-mockup.html.
const VIEWPORT = { width: 1280, height: 720 };

const TABS = [ 'bpmn', 'dmn' ];

const SCENARIOS = [ 'all', 'recommended', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'precedence', 'render' ];

// Every text of a finding must be recognisable as synthetic.
const SYNTHETIC = /synthetic|DEMO-|example\.org|demo:/;

const GROUP = '[data-group-id="group-demo-terminology"]';

const entry = (id) => `[data-entry-id="${id}"]`;

const PANEL_MESSAGES = [ 'error', 'warning', 'info' ]
  .map((severity) => `#demo-panel .bio-properties-panel-${severity}`)
  .join(', ');

// The scenario "Precedence". A synthetic foreign plugin and the library claim
// two entries. The texts are regular expression sources.
const OWN_ID = 'demo:coding requires a non-empty "demo:annotationId" \\(synthetic rule\\)';
const OWN_CODING_TEXT = 'Code DEMO-042 is inactive on tx\\.example\\.org \\(synthetic\\)\\.';
const FOREIGN_ID = 'Foreign plugin: an annotation ID is expected before the review \\(synthetic\\)\\.';
const FOREIGN_CODING = 'Foreign plugin: code DEMO-042 is blocked for new diagrams \\(synthetic\\)\\.';

// The panel appends the check time to the message of the own warning.
const OWN_CODING = `${OWN_CODING_TEXT} \\(checked at 10:42[^)]*\\)`;

// What the entries show per value of the control "Precedence". Several parts
// show as one message. `action` says whether the entry "Coding" offers the
// action of the own warning. The foreign messages carry none.
//
// | Entry | Foreign message | Own finding |
// |---|---|---|
// | Annotation ID | warning | error |
// | Coding | error | warning with an action |
const PRECEDENCES = {
  'foreign-first': {
    id: { severity: 'warning', parts: [ FOREIGN_ID ] },
    coding: { severity: 'error', parts: [ FOREIGN_CODING ] },
    action: false
  },
  'own-first': {
    id: { severity: 'error', parts: [ OWN_ID ] },
    coding: { severity: 'warning', parts: [ OWN_CODING ] },
    action: true
  },
  'most-severe': {
    id: { severity: 'error', parts: [ OWN_ID ] },
    coding: { severity: 'error', parts: [ FOREIGN_CODING ] },
    action: false
  },
  'merge': {
    id: { severity: 'error', parts: [ FOREIGN_ID, OWN_ID ] },
    coding: { severity: 'error', parts: [ FOREIGN_CODING, OWN_CODING ] },
    action: true
  },

  // The function of the host merges at "Coding". At "Annotation ID" the own
  // error wins over the weaker foreign message.
  'host-rule': {
    id: { severity: 'error', parts: [ OWN_ID ] },
    coding: { severity: 'error', parts: [ FOREIGN_CODING, OWN_CODING ] },
    action: true
  }
};

const DEFAULT_PRECEDENCE = 'foreign-first';

// The own text of the hint of number 7. The banner keeps its message.
const HINT = /^Server unreachable\. Bundled code systems only \(synthetic\)\.$/;

// The six display switches of the shell.
const DISPLAYS = [ 'banner', 'markers', 'counter', 'propertiesPanel', 'findingsList', 'toast' ];

// What the header of a collapsed list keeps in view. The DMN diagram has one
// lint warning more.
const COUNTS = {
  bpmn: /^1 error, 3 warnings, 1 info$/,
  dmn: /^1 error, 4 warnings, 1 info$/
};

// The separator of the strategy `merge`.
const MERGE_SEPARATOR = ' · ';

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

// Visible, and nothing of the page lies on top of it. The left edge and the
// right edge count too.
async function assertUncovered(page, selector) {
  await assertVisible(page, selector);

  const covered = await page.locator(selector).first().evaluate((node) => {
    const { left, right, top, bottom } = node.getBoundingClientRect();

    return [ left + 4, (left + right) / 2, right - 4 ]
      .map((x) => node.ownerDocument.elementFromPoint(x, (top + bottom) / 2))
      .filter((hit) => !node.contains(hit))
      .map((hit) => (hit ? String(hit.className) : 'nothing'));
  });

  assert(covered.length === 0, `"${selector}" is covered by "${covered.join('", "')}"`);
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

// The controls of the shell say which displays are on.
async function checkSwitches(page, off, { collapsed = false } = {}) {
  for (const name of DISPLAYS) {
    assert(await page.locator(`#demo-display-${name}`).isChecked() === !off.includes(name),
      `the control of "${name}" must be ${off.includes(name) ? 'off' : 'on'}`);
  }

  assert(await page.locator('#demo-list-collapsed').isChecked() === collapsed,
    `the control of the start state must be ${collapsed ? 'on' : 'off'}`);
}

// The displays that are off by default (issue #72).
const DEFAULT_OFF = [ 'banner', 'counter', 'toast' ];

const SERVER_ROW = '#demo-findings [data-finding-key="network:tx.example.org"]';

const heightOf = async (page, selector) => (await page.locator(selector).boundingBox()).height;

const expanded = (page) => page.locator('#demo-findings .bpd-list__toggle').getAttribute('aria-expanded');

// The user sees the whole row of the server and its button without scrolling
// (issue #76). Both lie inside the scroll area of the list, below its sticky
// header, and nothing covers the button.
async function checkServerRowInView(page) {
  const view = await page.locator('#demo-findings').evaluate((host, [ row, action ]) => {
    const document = host.ownerDocument;
    const body = host.querySelector('.bpd-list__body');

    const box = (node) => {
      const { top, bottom, height } = node.getBoundingClientRect();

      return { top, bottom, height };
    };

    return {
      scrolled: body.scrollTop + host.scrollTop + document.scrollingElement.scrollTop,

      // The part of the rows that a user can see: below the header, above the
      // lower edge of the list, of its container and of the window.
      top: box(host.querySelector('.bpd-list thead th')).bottom,
      bottom: Math.min(
        box(body).top + body.clientHeight,
        box(host).bottom,
        document.defaultView.innerHeight
      ),
      parts: { row: box(document.querySelector(row)), button: box(document.querySelector(action)) }
    };
  }, [ SERVER_ROW, `${SERVER_ROW} .bpd-list__action` ]);

  assert(view.scrolled === 0, `the findings list was scrolled by ${view.scrolled} pixels`);

  for (const [ name, { top, bottom, height } ] of Object.entries(view.parts)) {
    assert(height > 0 && top >= view.top && bottom <= view.bottom,
      `the ${name} of the server lies at ${top} to ${bottom}, the visible rows at ${view.top} to ${view.bottom}`);
  }

  await assertUncovered(page, `${SERVER_ROW} .bpd-list__action`);
}

// The diagram keeps enough room next to the expanded list: the canvas gets all
// that the list leaves, more than half of the editor, and no element is cut off.
async function checkDiagramRoom(page) {
  const [ editor, canvas, list ] = [
    await heightOf(page, '.demo-editor'),
    await heightOf(page, '#demo-canvas'),
    await heightOf(page, '#demo-findings')
  ];

  assert(Math.abs(editor - canvas - list) < 1, `the canvas has ${canvas} of ${editor} pixels next to a list of ${list}`);
  assert(canvas > editor / 2, `the canvas has only ${canvas} of ${editor} pixels`);

  const frame = await page.locator('#demo-canvas').boundingBox();

  for (const shape of await page.locator('#demo-canvas .djs-shape').all()) {
    const { x, y, width, height } = await shape.boundingBox();

    assert(
      x >= frame.x && y >= frame.y && x + width <= frame.x + frame.width && y + height <= frame.y + frame.height,
      `the element "${await shape.getAttribute('data-element-id')}" is cut off`
    );
  }
}

// A collapsed list is its header with the counts. The canvas gets the room.
async function checkCollapsed(page) {
  assert(await expanded(page) === 'false', 'the findings list is not collapsed');
  assert(!(await page.locator('#demo-findings [data-finding-key]').first().isVisible()), 'the rows of a collapsed list show');

  await assertVisible(page, '#demo-findings .bpd-list__counts');

  const list = await heightOf(page, '#demo-findings');
  const [ editor, canvas ] = [ await heightOf(page, '.demo-editor'), await heightOf(page, '#demo-canvas') ];

  assert(list < 60, `the collapsed list takes ${list} pixels`);
  assert(Math.abs(editor - canvas - list) < 1, `the canvas has ${canvas} of ${editor} pixels next to a list of ${list}`);
}

async function checkPanelEntry(page, entryId, severity, pattern) {
  const selector = `#demo-panel ${entry(entryId)} .bio-properties-panel-${severity}`;

  await assertVisible(page, selector);
  await assertText(page, selector, pattern);
  await checkPanelMessages(page);
}

// Every message of the panel has one icon, the one of the library (issue #73). It
// stands in a box with a thick edge at its start (issue #85).
async function checkPanelMessages(page) {
  const looks = await page.locator(PANEL_MESSAGES).evaluateAll((messages) => messages.map((message) => {
    const { getComputedStyle } = message.ownerDocument.defaultView;
    const icon = getComputedStyle(message, '::before');
    const { borderTopWidth, borderInlineStartWidth, backgroundColor } = getComputedStyle(message);

    return {
      className: message.className,
      box: borderTopWidth === '1px' && borderInlineStartWidth === '3px' && backgroundColor !== 'rgba(0, 0, 0, 0)',
      own: icon.content !== 'none' && icon.clipPath.startsWith('path('),
      foreign: [ ...message.querySelectorAll('svg') ].filter((svg) => getComputedStyle(svg).display !== 'none').length
    };
  }));

  assert(looks.length > 0, 'the panel shows no message');

  for (const { className, box, own, foreign } of looks) {
    assert(box, `"${className}" has no box`);
    assert(own && foreign === 0, `"${className}" has ${own ? 'the' : 'no'} icon of the library and ${foreign} of the panel`);
  }
}

// The text of a panel message without the label of its action button.
function messageText(node) {
  const copy = node.cloneNode(true);

  for (const button of copy.querySelectorAll('button')) {
    button.remove();
  }

  return (copy.textContent || '').trim();
}

// What an entry of the panel shows: the severity and the text of its message.
async function entryMessage(page, entryId) {
  for (const severity of [ 'error', 'warning', 'info' ]) {
    const locator = page.locator(`#demo-panel ${entry(entryId)} .bio-properties-panel-${severity}`);

    if (await locator.count()) {
      return { severity, text: await locator.first().evaluate(messageText) };
    }
  }

  return { severity: 'none', text: '' };
}

async function checkSharedEntry(page, entryId, { severity, parts }) {
  const pattern = new RegExp(`^${parts.join(MERGE_SEPARATOR)}$`);

  let shown;

  await poll(async () => {
    shown = await entryMessage(page, entryId);

    return shown.severity === severity && pattern.test(shown.text);
  }, async () => `"${entryId}" shows the ${shown.severity} "${shown.text}", expected the ${severity} ${pattern}`);
}

// The scenario "Precedence" with one value of the control.
async function checkPrecedence(page, precedence) {
  const expected = PRECEDENCES[precedence];

  await checkSharedEntry(page, 'demo-annotation-id', expected.id);
  await checkSharedEntry(page, 'demo-coding', expected.coding);

  const actions = page.locator(`#demo-panel ${entry('demo-coding')} button`, { hasText: 'Use successor DEMO-043' });

  assert(await actions.count() === (expected.action ? 1 : 0),
    `"Coding" ${expected.action ? 'must offer' : 'must not offer'} the action of the own warning with "${precedence}"`);

  // Whatever the entries show, nothing is lost. The list keeps a row per
  // message and the marker counts all four.
  const rows = await page.locator('#demo-findings [data-finding-key]').allTextContents();

  assert(rows.length === 4, `the findings list shows ${rows.length} rows with "${precedence}", expected 4`);

  for (const part of [ OWN_ID, OWN_CODING_TEXT, FOREIGN_ID, FOREIGN_CODING ]) {
    assert(rows.some((row) => new RegExp(part).test(row)), `the findings list lost the message ${part} with "${precedence}"`);
  }

  assert(await page.locator('#demo-findings [data-finding-key]', { hasText: 'external' }).count() === 2,
    'the two foreign messages are rows of the source "external"');

  const label = await page.locator('#demo-canvas .bpd-marker button').first().getAttribute('aria-label');

  assert(/2 errors, 2 warnings/.test(label || ''), `the marker is labelled "${label}" with "${precedence}"`);
}

// The contrast between the border of a control and the background behind it.
function borderContrast(node) {
  const luminance = (colour) => {
    const [ r, g, b ] = colour.match(/[\d.]+/g).slice(0, 3).map((value) => {
      const channel = Number(value) / 255;

      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const { getComputedStyle } = node.ownerDocument.defaultView;

  const [ light, dark ] = [
    luminance(getComputedStyle(node).borderTopColor),
    luminance(getComputedStyle(node.parentElement).backgroundColor)
  ].sort((a, b) => b - a);

  return (light + 0.05) / (dark + 0.05);
}

// The banner and the toast as the render hooks of the host show them.
async function checkHostRendering(page) {

  // The hook of the banner replaces the default notice.
  await assertVisible(page, '#demo-banner .demo-host-notice');
  await assertAbsent(page, '#demo-banner .bpd-notice');
  await assertText(page, '#demo-banner .demo-host-notice__tag', /^Host status line$/);
  await assertText(page, '#demo-banner .demo-host-notice__severity', /^Warning:$/);
  await assertText(page, '#demo-banner .demo-host-notice__text', /tx\.example\.org is unreachable \(synthetic\)/);
  await assertText(page, '#demo-banner .demo-host-notice__action', /^Retry$/);
  await assertText(page, '#demo-banner .demo-host-notice__close', /^Close$/);

  // The rules of docs/host-renderers.md for the controls of a replacement.
  for (const control of await page.locator('#demo-banner .demo-host-notice button').all()) {
    const name = await control.textContent();
    const { width, height } = await control.boundingBox();
    const contrast = await control.evaluate(borderContrast);

    assert(width >= 24 && height >= 24, `the control "${name}" is ${width} by ${height} pixels, expected at least 24 by 24`);
    assert(contrast >= 3, `the border of the control "${name}" has a contrast of ${contrast.toFixed(2)} to 1, expected 3 to 1`);
  }

  // The live region stays with the renderer. The replacement adds no second one.
  assert(await page.locator('#demo-banner [role="status"]').count() === 1, 'the banner keeps exactly one live region');
  assert(await page.locator('#demo-banner .demo-host-notice [role], #demo-banner .demo-host-notice[role]').count() === 0,
    'the replacement sets no role');

  // The hook of the toast adjusts the default notice.
  await checkToast(page);
  await assertText(page, '#demo-canvas .bpd-toast .bpd-notice__body .demo-host-note', /^Added by the render hook of the host \(synthetic\)\.$/);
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
    await assertUncovered(page, '#demo-canvas .bpd-counter__button');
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

    // The banner says what happened. The hint says what it means here.
    await checkPanelEntry(page, 'demo-search', 'info', HINT);
    await checkBanner(page);

    // The hint is no finding. The list still shows the cause once.
    assert(await page.locator('#demo-findings [data-finding-key="network:tx.example.org"]').count() === 1,
      'the findings list shows the finding about the server once');
    await assertText(page, '#demo-findings [data-finding-key="network:tx.example.org"]', /tx\.example\.org is unreachable/);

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

  // The default of the library: the foreign message keeps its entry.
  async precedence(page) {
    await checkPrecedence(page, DEFAULT_PRECEDENCE);

    assert(await page.locator('#demo-precedence').inputValue() === DEFAULT_PRECEDENCE,
      'the control "Precedence" starts with the default of the library');
  },

  // Without a hook the renderers show the default notice.
  async render(page) {
    await checkBanner(page);
    await checkToast(page);
    await assertAbsent(page, '.demo-host-notice');
    await assertAbsent(page, '.demo-host-note');

    assert(await page.locator('#demo-render').inputValue() === 'default',
      'the control "Host rendering" starts with the default notice');
  },

  async all(page) {
    await checkBanner(page);
    await checkToast(page);
    await assertVisible(page, '#demo-canvas .bpd-marker');
    await assertUncovered(page, '#demo-canvas .bpd-counter__button');
    await assertVisible(page, '#demo-findings .bpd-list');
    await assertVisible(page, `#demo-panel ${GROUP} .bio-properties-panel-dot--error`);
    await checkPanelEntry(page, 'demo-annotation-id', 'error', /synthetic rule/);
    await checkPanelEntry(page, 'demo-coding', 'warning', /DEMO-042 is inactive/);
    await checkPanelEntry(page, 'demo-search', 'info', HINT);
    await checkSwitches(page, []);

    assert(await expanded(page) === 'true', 'the findings list is expanded');
  },

  // The set of demo/src/diagnostics.json with the same findings as "all". It
  // is the default of the library (issue #72): markers, panel and list.
  async recommended(page) {
    await assertAbsent(page, '#demo-banner .bpd-notice');
    await assertAbsent(page, '.bpd-toast');
    await assertAbsent(page, '#demo-canvas .bpd-counter');
    await assertVisible(page, '#demo-canvas .bpd-marker');
    await assertVisible(page, `#demo-panel ${GROUP} .bio-properties-panel-dot--error`);
    await checkPanelEntry(page, 'demo-coding', 'warning', /DEMO-042 is inactive/);
    await checkPanelEntry(page, 'demo-search', 'info', HINT);
    await checkSwitches(page, DEFAULT_OFF);

    assert(await expanded(page) === 'true', 'the findings list is expanded');

    // Only the list shows the state of the application and the import warning.
    await assertVisible(page, `${SERVER_ROW} .bpd-list__action`);
    await assertText(page, SERVER_ROW, /tx\.example\.org is unreachable \(synthetic\)/);
    await assertText(page, SERVER_ROW, /Retry/);
    await checkServerRowInView(page);
    await assertVisible(page, '#demo-findings tr:has-text("demo:foo")');

    await checkDiagramRoom(page);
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

    await checkToastAction(page);
  },

  // The user collapses the list. Then the list runs the action of the server.
  async recommended(page, tab) {
    const before = await heightOf(page, '#demo-canvas');

    await page.locator('#demo-findings .bpd-list__toggle').click();

    await checkCollapsed(page);
    await assertText(page, '#demo-findings .bpd-list__counts', COUNTS[tab]);
    await checkSwitches(page, DEFAULT_OFF, { collapsed: true });

    assert(await heightOf(page, '#demo-canvas') > before + 100, 'the canvas did not get the room of the list');

    await page.locator('#demo-findings .bpd-list__toggle').click();
    await page.locator(`${SERVER_ROW} .bpd-list__action`).click();

    await page.waitForSelector(SERVER_ROW, { state: 'detached' });
  }
};

// After the button of the toast: the list is open and has the focus.
async function checkToastAction(page) {
  assert(await expanded(page) === 'true', 'the button of the toast did not expand the list');
  assert(await page.locator('#demo-findings [data-finding-key]').first().isVisible(), 'the finding of the import does not show');
  assert(await page.locator('#demo-findings .bpd-list').evaluate((node) => node.matches(':focus')), 'the list has no focus');
  await assertAbsent(page, '.bpd-toast .bpd-notice');
}

const ready = (page, tab, scenario) =>
  page.waitForSelector(`body[data-demo-ready="${tab}:${scenario}"]`, { timeout: 30000 });

// The state is shown with these values of the two option controls.
const readyWith = (page, tab, scenario, { precedence = DEFAULT_PRECEDENCE, render = 'default' } = {}) =>
  page.waitForSelector(
    `body[data-demo-ready="${tab}:${scenario}"][data-demo-precedence="${precedence}"][data-demo-render="${render}"]`,
    { timeout: 30000 }
  );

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

  // In a narrow window the diagram needs the whole width of the canvas, and the palette
  // covers a part of it. Only the BPMN tab fits its diagram.
  async 'the first element is free in a window of 1024 pixels'(page, tab, base) {
    if (tab !== 'bpmn') {
      return;
    }

    // In the higher window, the palette changes its columns while the page loads.
    try {
      for (const height of [ 768, 900 ]) {
        await page.setViewportSize({ width: 1024, height });
        await page.goto(`${base}?tab=${tab}&scenario=clean`);
        await ready(page, tab, 'clean');

        const palette = await page.locator('#demo-canvas .djs-palette').boundingBox();
        const start = await page.locator('#demo-canvas [data-element-id="StartEvent_Demo"]').boundingBox();

        assert(start.x > palette.x + palette.width,
          `${height} pixels high: the start event begins at ${start.x}, the palette ends at ${palette.x + palette.width}`);
        await checkDiagramRoom(page);
      }
    } finally {
      await page.setViewportSize(VIEWPORT);
    }
  },

  // The size of a window of 1440 by 900 pixels at a browser zoom of 200 %.
  async 'the button of the toast can be used in a window of 720 by 450 pixels'(page, tab, base) {
    const button = '#demo-canvas .bpd-toast .bpd-notice__action';

    try {
      await page.setViewportSize({ width: 720, height: 450 });
      await page.goto(`${base}?tab=${tab}&scenario=9`);
      await ready(page, tab, '9');

      await page.locator(button).scrollIntoViewIfNeeded();
      await assertUncovered(page, button);

      await ACTIONS[9](page);
    } finally {
      await page.setViewportSize(VIEWPORT);
    }
  },

  // The canvas remembers its size. The shell tells it when the size changes.
  async 'a finding leads to its element after the window got narrower'(page, tab, base) {
    await page.goto(`${base}?tab=${tab}&scenario=2`);
    await ready(page, tab, '2');

    const canvas = page.locator('#demo-canvas');
    const element = canvas.locator(`[data-element-id="${ELEMENTS[tab].second}"]`);

    // How far the element reaches over the right edge of the canvas, in pixels.
    const hidden = async () => {
      const [ frame, box ] = [ await canvas.boundingBox(), await element.boundingBox() ];

      return Math.round(box.x + box.width - frame.x - frame.width);
    };

    try {
      await page.setViewportSize({ ...VIEWPORT, width: 960 });

      assert(await hidden() > 0, 'the narrow window hides nothing of the element, so this check proves nothing');

      await page.locator('#demo-findings [data-finding-key]', { hasText: 'Code system version' })
        .locator('button').first().click();

      await poll(async () => await hidden() <= 0, async () => `the canvas hides ${await hidden()} pixels of the element`);
    } finally {
      await page.setViewportSize(VIEWPORT);
    }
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

  // Issue #45: the option `precedence` of the panel adapter.
  async 'the control "Precedence" decides what a shared entry shows'(page, tab, base) {
    await page.goto(`${base}?tab=${tab}&scenario=precedence`);
    await readyWith(page, tab, 'precedence');

    await page.locator('#demo-precedence').focus();

    // Every value, and the default once more at the end.
    for (const precedence of [ ...Object.keys(PRECEDENCES).filter((name) => name !== DEFAULT_PRECEDENCE), DEFAULT_PRECEDENCE ]) {
      await page.selectOption('#demo-precedence', precedence);
      await readyWith(page, tab, 'precedence', { precedence });

      await checkPrecedence(page, precedence);

      assert(await activeId(page) === 'demo-precedence', `the control "Precedence" lost the focus with "${precedence}"`);

      // The address carries the value. The default keeps it short.
      const parameter = new URL(page.url()).searchParams.get('precedence');

      assert(parameter === (precedence === DEFAULT_PRECEDENCE ? null : precedence),
        `the address carries the precedence "${parameter}" with "${precedence}"`);
    }

    // The address sets the control.
    await page.goto(`${base}?tab=${tab}&scenario=precedence&precedence=merge`);
    await readyWith(page, tab, 'precedence', { precedence: 'merge' });

    assert(await page.locator('#demo-precedence').inputValue() === 'merge', 'the address did not set the control "Precedence"');

    await checkPrecedence(page, 'merge');

    // The action of the own warning still works inside the merged message.
    // It removes the cause of both messages at "Coding".
    await page.locator(`#demo-panel ${entry('demo-coding')} button`, { hasText: 'Use successor DEMO-043' }).click();

    const rows = page.locator('#demo-findings [data-finding-key]');

    await poll(async () => await rows.count() === 2,
      async () => `the list shows ${await rows.count()} rows after the action, expected the 2 of "Annotation ID"`);
    await poll(async () => (await entryMessage(page, 'demo-coding')).severity === 'none',
      async () => `"Coding" still shows "${(await entryMessage(page, 'demo-coding')).text}"`);

    await checkSharedEntry(page, 'demo-annotation-id', PRECEDENCES.merge.id);

    // An unknown value falls back to the default.
    await page.goto(`${base}?tab=${tab}&scenario=precedence&precedence=unknown`);
    await readyWith(page, tab, 'precedence');

    await checkPrecedence(page, DEFAULT_PRECEDENCE);
  },

  // Issue #46: the option `render` of the banner and of the import toast.
  async 'the control "Host rendering" switches between the default notice and the hook'(page, tab, base) {
    await page.goto(`${base}?tab=${tab}&scenario=render`);
    await readyWith(page, tab, 'render');

    await CHECKS.render(page, tab);

    await page.locator('#demo-render').focus();
    await page.selectOption('#demo-render', 'custom');
    await readyWith(page, tab, 'render', { render: 'custom' });

    await checkHostRendering(page);

    assert(await activeId(page) === 'demo-render', 'the control "Host rendering" lost the focus');
    assert(new URL(page.url()).searchParams.get('render') === 'custom', 'the address does not carry the rendering');

    // The replacement keeps the action of the finding.
    await page.locator('#demo-banner .demo-host-notice__action').click();
    await page.waitForSelector('#demo-banner .demo-host-notice', { state: 'detached' });

    assert(await page.locator('#demo-findings [data-finding-key="network:tx.example.org"]').count() === 0,
      '"Retry" of the host status line resolves the finding about the server');

    // The adjusted toast keeps its action.
    await page.locator('#demo-canvas .bpd-toast .bpd-notice__action').click();

    assert(await page.locator('#demo-findings select').inputValue() === 'import',
      'the action of the adjusted toast filters the findings list');

    // The address sets the control. The close control of the replacement
    // closes the banner.
    await page.goto(`${base}?tab=${tab}&scenario=all&render=custom`);
    await readyWith(page, tab, 'all', { render: 'custom' });

    assert(await page.locator('#demo-render').inputValue() === 'custom', 'the address did not set the control "Host rendering"');

    await checkHostRendering(page);

    await page.locator('#demo-banner .demo-host-notice__close').click();
    await page.waitForSelector('#demo-banner .demo-host-notice', { state: 'detached' });

    // Back to the default notice.
    await page.selectOption('#demo-render', 'default');
    await readyWith(page, tab, 'all');

    await checkBanner(page);
    await assertAbsent(page, '.demo-host-notice');
    await assertAbsent(page, '.demo-host-note');
  },

  // Issue #66: one control per display of the library.
  async 'every display switch hides its display and keeps the focus'(page, tab, base) {
    const displays = {
      banner: '#demo-banner .bpd-notice',
      markers: '#demo-canvas .bpd-marker',
      counter: '#demo-canvas .bpd-counter',
      propertiesPanel: `#demo-panel ${entry('demo-coding')} .bio-properties-panel-warning`,
      findingsList: '#demo-findings .bpd-list',
      toast: '#demo-canvas .bpd-toast .bpd-notice'
    };

    await page.goto(`${base}?tab=${tab}&scenario=all`);
    await ready(page, tab, 'all');

    const canvas = await heightOf(page, '#demo-canvas');

    for (const name of DISPLAYS) {
      const control = page.locator(`#demo-display-${name}`);

      await control.focus();
      await page.keyboard.press('Space');
      await ready(page, tab, 'all');

      // The counter toggles the markers. It goes with them.
      const off = name === 'markers' ? [ 'markers', 'counter' ] : [ name ];

      await checkSwitches(page, off);

      for (const [ display, selector ] of Object.entries(displays)) {
        const shows = await page.locator(selector).count() > 0 && await page.locator(selector).first().isVisible();

        assert(shows === !off.includes(display), `"${display}" ${shows ? 'shows' : 'does not show'} with "${name}" off`);
      }

      assert(await activeId(page) === `demo-display-${name}`, `the control of "${name}" lost the focus`);
      assert(new URL(page.url()).searchParams.get(name) === 'off', `the address does not say that "${name}" is off`);

      await assertText(page, '#demo-hint', /Switched off here: \d/);

      if (name === 'markers') {
        assert(await page.locator('#demo-display-counter').isDisabled(), 'the control of the counter needs the markers');
      }

      if (name === 'findingsList') {
        assert(await page.locator('#demo-list-collapsed').isDisabled(), 'a list that is off has no start state');
        assert(await heightOf(page, '#demo-canvas') > canvas + 100, 'the canvas did not get the room of the list');

        // Without a list the toast shows the details itself.
        await assertText(page, '.bpd-toast .bpd-notice__action', /^Show details$/);
      }

      await page.keyboard.press('Space');
      await ready(page, tab, 'all');

      await checkSwitches(page, []);

      assert(!new URL(page.url()).searchParams.has(name), `the address still carries "${name}"`);
    }
  },

  async 'the start state of the list has a control and survives a change of the scenario'(page, tab, base) {
    await page.goto(`${base}?tab=${tab}&scenario=all`);
    await ready(page, tab, 'all');

    const canvas = await heightOf(page, '#demo-canvas');

    // The button of the list. The editor keeps running.
    await page.locator('#demo-findings .bpd-list__toggle').click();

    await checkCollapsed(page);
    await checkSwitches(page, [], { collapsed: true });

    assert(await heightOf(page, '#demo-canvas') > canvas + 100, 'the canvas did not get the room of the list');
    assert(await page.locator('#demo-findings .bpd-list__toggle').evaluate((node) => node.matches(':focus')),
      'the button of the list lost the focus');
    assert(await page.locator('body[data-demo-ready]').count() === 1, 'the button of the list restarted the editor');

    await page.selectOption('#demo-scenario', '1');
    await ready(page, tab, '1');

    await checkCollapsed(page);

    // The other tab keeps it too.
    const other = tab === 'bpmn' ? 'dmn' : 'bpmn';

    await page.locator(`#demo-tab-${other}`).click();
    await ready(page, other, '1');

    await checkCollapsed(page);

    // The control of the shell.
    await page.locator('#demo-list-collapsed').focus();
    await page.keyboard.press('Space');
    await ready(page, other, '1');

    assert(await expanded(page) === 'true', 'the control did not start the list expanded');
    assert(await activeId(page) === 'demo-list-collapsed', 'the control of the start state lost the focus');

    // The address sets it.
    await page.goto(`${base}?tab=${tab}&scenario=all&list=collapsed&counter=off&toast=unknown`);
    await ready(page, tab, 'all');

    await checkCollapsed(page);
    await checkSwitches(page, [ 'counter' ], { collapsed: true });
  },

  async 'the recommended set loads the file, the numbered scenarios show every display again'(page, tab, base) {
    await page.goto(`${base}?tab=${tab}&scenario=all&banner=off`);
    await ready(page, tab, 'all');

    await page.selectOption('#demo-scenario', 'recommended');
    await ready(page, tab, 'recommended');

    // The earlier choice is gone.
    await CHECKS.recommended(page, tab);

    await page.selectOption('#demo-scenario', '3');
    await ready(page, tab, '3');

    await checkSwitches(page, []);

    assert(await expanded(page) === 'true', 'the list of the scenario 3 is expanded');
    await assertVisible(page, '#demo-canvas .bpd-counter__button');
  },

  // Issue #72: banner, counter and toast are off by default. A switch turns
  // each one on.
  async 'the recommended set turns on the banner, the counter and the toast'(page, tab, base) {
    const displays = {
      banner: () => checkBanner(page),
      counter: () => assertUncovered(page, '#demo-canvas .bpd-counter__button'),
      toast: () => checkToast(page)
    };

    await page.goto(`${base}?tab=${tab}&scenario=recommended`);
    await ready(page, tab, 'recommended');

    const canvas = await heightOf(page, '#demo-canvas');

    const off = [ ...DEFAULT_OFF ];

    for (const [ name, check ] of Object.entries(displays)) {
      await page.locator(`#demo-display-${name}`).focus();
      await page.keyboard.press('Space');
      await ready(page, tab, 'recommended');

      off.splice(off.indexOf(name), 1);

      await checkSwitches(page, off);
      await check();

      assert(new URL(page.url()).searchParams.get(name) === 'on', `the address does not say that "${name}" is on`);

      await assertText(page, '#demo-hint', /Switched on here: \d/);
    }

    // Without the banner its room goes to the canvas.
    assert(await heightOf(page, '#demo-canvas') < canvas - 20, 'the banner takes no room from the canvas');

    await page.selectOption('#demo-scenario', 'all');
    await ready(page, tab, 'all');
    await page.selectOption('#demo-scenario', 'recommended');
    await ready(page, tab, 'recommended');

    // The file counts again.
    await CHECKS.recommended(page, tab);

    assert(await heightOf(page, '#demo-canvas') === canvas, 'the canvas did not get the room of the banner back');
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
  if (scenario === 'all') {
    return `${tab}-all-states.png`;
  }

  // The numbered states of the sketch keep their names.
  return /^\d$/.test(scenario) ? `${tab}-state-${scenario}.png` : `${tab}-${scenario}.png`;
}

// Build the demo and serve the build, unless a served demo was named.
async function serve() {
  const url = servedUrl();

  if (url) {

    // Fail once with a clear message, not once per scenario.
    const response = await fetch(url).catch((error) => {
      throw new Error(`no demo answers at ${url} (${error.cause?.code || error.message})`);
    });

    if (!response.ok) {
      throw new Error(`${url} answers with the status ${response.status}`);
    }

    console.log(`Checking the served demo at ${url}\n`);

    return { base: url, close: async () => {} };
  }

  await build({ root: demoDir, logLevel: 'warn' });

  const server = await preview({ root: demoDir, logLevel: 'warn', preview: { host: '127.0.0.1', port: 4319 } });

  return {
    base: server.resolvedUrls.local[0],
    close: () => new Promise((resolve) => server.httpServer.close(resolve))
  };
}

async function run() {
  const { base, close } = await serve();

  // Everything that the demo may request lives at this origin.
  const origin = `${new URL(base).origin}/`;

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

      if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) {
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
    await close();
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
