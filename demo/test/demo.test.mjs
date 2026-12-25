// Static checks of the demo. They need no browser.
//
// - Every state of the sketch has a scenario.
// - The demo data is recognisable as synthetic.
// - The demo loads nothing from another host.
// - The two option controls offer what the library offers.
// - Each display switch of the library has a control. The recommended set and
//   the toast are those of the integration guide.
// - The synthetic foreign plugin knows nothing about the library.
//
// `scripts/screenshots.mjs` checks the rendered states in a browser.

/* global URLSearchParams */
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { readDisplays } from '../../src/core/index.js';
import {
  DEFAULT_PANEL_PRECEDENCE,
  PANEL_PRECEDENCES,
  applyPrecedence,
  normalizePrecedence
} from '../../src/properties-panel/index.js';

import {
  ANNOTATION_ID,
  CODING,
  DEMO_HOST,
  ENTRIES,
  INACTIVE_CODE,
  OUTDATED_VERSION_CODE,
  createBpmnXml,
  createDmnXml
} from '../src/data.js';
import recommended from '../src/diagnostics.json' with { type: 'json' };
import { LIST_PARAMETER, SWITCHES, configOf, describeDisplays, noChoices, readChoices } from '../src/displays.js';
import {
  FOREIGN_CODING_MESSAGE,
  FOREIGN_ID_MESSAGE,
  createForeignSenderModule,
  readForeignDiagnostics
} from '../src/foreign-sender.js';
import { EMPTY_ENTRY_MESSAGE, REQUIRES_ID_MESSAGE, bpmnLint, dmnLint } from '../src/lint.js';
import {
  DEFAULT_PRECEDENCE,
  DEFAULT_RENDERING,
  PRECEDENCES,
  RENDERINGS,
  findPrecedence,
  findRendering,
  hostRule
} from '../src/options.js';
import { besidePalette } from '../src/fit.js';
import { DEFAULT_SCENARIO, SCENARIOS, findScenario } from '../src/scenarios.js';
import { MIRROR_RULE, REQUEST_SOURCE, UNREACHABLE_KEY, checkCodings, checkServer } from '../src/terminology.js';

const demoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SYNTHETIC = /synthetic|DEMO-|example\.org/i;

const EVERYTHING = { missingId: true, inactiveCode: true, outdatedVersion: true, unparsable: true, emptyRule: true };

test('every state of the sketch has exactly one scenario', () => {
  const numbers = SCENARIOS.filter((scenario) => scenario.number).map((scenario) => scenario.number);

  assert.deepEqual(numbers, [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ]);

  for (const scenario of SCENARIOS) {
    assert.ok(scenario.label, `scenario ${scenario.id} has a label`);
    assert.ok(scenario.hint, `scenario ${scenario.id} has a hint`);
  }

  assert.equal(new Set(SCENARIOS.map((scenario) => scenario.id)).size, SCENARIOS.length);
});

test('an unknown scenario falls back to the default', () => {
  assert.equal(findScenario('does-not-exist').id, DEFAULT_SCENARIO);
  assert.equal(findScenario(null).id, DEFAULT_SCENARIO);
  assert.equal(findScenario('9').number, 9);
});

test('the panel scenarios name entries of the synthetic provider', () => {
  const entries = Object.values(ENTRIES);

  for (const scenario of SCENARIOS.filter((candidate) => candidate.showEntry)) {
    assert.ok(entries.includes(scenario.showEntry), `scenario ${scenario.id} opens a known entry`);
    assert.ok(scenario.select, `scenario ${scenario.id} selects an element first`);
  }
});

test('the scenario of the findings list picks a row per notation', () => {
  const { activate } = findScenario('8');

  assert.equal(activate.bpmn({ source: 'bpmnlint' }), true);
  assert.equal(activate.bpmn({ source: 'import' }), false);
  assert.equal(activate.dmn({ message: EMPTY_ENTRY_MESSAGE }), true);
});

test('the synthetic check reports the inactive code with one action and a check time', () => {
  const calls = [];

  const findings = checkCodings(
    [ { id: 'A', coding: INACTIVE_CODE }, { id: 'B', coding: OUTDATED_VERSION_CODE }, { id: 'C', coding: 'DEMO-001' } ],
    { useCode: (...args) => calls.push(args), checkedAt: 42 }
  );

  assert.equal(findings.length, 2);

  const [ warning, info ] = findings;

  assert.equal(warning.severity, 'warning');
  assert.deepEqual(warning.scope, { type: 'entry', elementId: 'A', entryId: ENTRIES.CODING });
  assert.equal(warning.checkedAt, 42);
  assert.equal(typeof warning.action.label, 'string');

  warning.action.onClick();

  assert.deepEqual(calls, [ [ 'A', 'DEMO-043' ] ]);

  assert.equal(info.severity, 'info');
  assert.deepEqual(info.scope, { type: 'element', elementId: 'B' });
  assert.equal(info.action, undefined);
});

test('the synthetic server yields one application finding that the mirror rule matches', () => {
  assert.deepEqual(checkServer({ reachable: true, retry() {} }), []);

  let retried = 0;

  const [ finding, ...rest ] = checkServer({ reachable: false, retry: () => retried++ });

  assert.equal(rest.length, 0);
  assert.equal(finding.key, UNREACHABLE_KEY);
  assert.deepEqual(finding.scope, { type: 'application' });
  assert.equal(finding.action.label, 'Retry');

  finding.action.onClick();

  assert.equal(retried, 1);

  assert.equal(MIRROR_RULE.source, REQUEST_SOURCE);
  assert.ok(MIRROR_RULE.key.test(finding.key));
  assert.deepEqual(MIRROR_RULE.entryIds, [ ENTRIES.SEARCH ]);

  // The hint says what the cause means for the entry. It does not repeat the banner.
  assert.ok(MIRROR_RULE.message);
  assert.ok(!finding.message.includes(MIRROR_RULE.message));
});

test('every text of a finding is recognisable as synthetic', () => {
  const messages = [
    ...checkCodings(
      [ { id: 'A', coding: INACTIVE_CODE }, { id: 'B', coding: OUTDATED_VERSION_CODE } ],
      { useCode() {} }
    ).map((finding) => finding.message),
    ...checkServer({ reachable: false, retry() {} }).map((finding) => finding.message),
    MIRROR_RULE.message,
    REQUIRES_ID_MESSAGE,
    EMPTY_ENTRY_MESSAGE
  ];

  for (const message of messages) {
    assert.match(message, SYNTHETIC);
  }
});

test('the diagrams are synthetic and name the reserved example host only', () => {
  for (const xml of [ createBpmnXml(), createBpmnXml(EVERYTHING), createDmnXml(), createDmnXml(EVERYTHING) ]) {
    assert.match(xml, /Synthetic demo diagram/);

    for (const [ , name ] of xml.matchAll(/ name="([^"]*)"/g)) {
      assert.match(name, /synthetic/i, `the name "${name}" says that it is synthetic`);
    }

    for (const [ , code ] of xml.matchAll(/demo:coding="([^"]*)"/g)) {
      assert.match(code, /^DEMO-\d{3}$/);
    }
  }

  assert.equal(DEMO_HOST, 'tx.example.org');
});

test('the diagram options produce the content that the states need', () => {
  assert.doesNotMatch(createBpmnXml(), /demo:foo/);
  assert.match(createBpmnXml({ unparsable: true }), /<demo:foo /);
  assert.match(createDmnXml({ unparsable: true }), /<demo:foo /);

  assert.match(createBpmnXml(), /id="Task_Staging"[^>]* demo:annotationId="staging-1" demo:coding="DEMO-001"/);
  assert.match(createBpmnXml({ missingId: true, inactiveCode: true }), /id="Task_Staging" name="[^"]*" demo:coding="DEMO-042"/);

  assert.match(createDmnXml(), /<inputEntry id="InputEntry_2">\s*<text>&gt;= 10<\/text>/);
  assert.match(createDmnXml({ emptyRule: true }), /<inputEntry id="InputEntry_2">\s*<text><\/text>/);
});

test('the synthetic lint rules report what the states need', () => {
  const report = (setup, rule, node) => {
    const reports = [];

    const factory = setup.resolver.resolveRule('demo', rule);

    factory().check(node, { report: (...args) => reports.push(args) });

    return reports;
  };

  const element = (type, attributes) => ({ $type: type, id: 'X', get: (name) => attributes[name] });

  const missing = report(bpmnLint, 'demo-annotation-requires-id', element('bpmn:Task', { 'demo:coding': 'DEMO-001' }));

  assert.equal(missing.length, 1);
  assert.equal(missing[0][0], 'X');
  assert.deepEqual(missing[0][2], { propertiesPanel: { entryIds: [ ENTRIES.ANNOTATION_ID ] } });

  assert.equal(report(bpmnLint, 'demo-annotation-requires-id',
    element('bpmn:Task', { 'demo:coding': 'DEMO-001', 'demo:annotationId': 'a' })).length, 0);

  assert.equal(report(dmnLint, 'demo-annotation-requires-id',
    element('dmn:Decision', { 'demo:coding': 'DEMO-001' })).length, 1);

  const emptyEntry = { $type: 'dmn:UnaryTests', id: 'E', text: '', $parent: { $type: 'dmn:DecisionRule' } };

  assert.equal(report(dmnLint, 'demo-empty-input-entry', emptyEntry).length, 1);
  assert.equal(report(dmnLint, 'demo-empty-input-entry', { ...emptyEntry, text: '< 10' }).length, 0);

  assert.throws(() => bpmnLint.resolver.resolveRule('demo', 'unknown'));
});

// The scenarios of the two option controls ----------------------------------

test('each option control has exactly one scenario', () => {
  assert.deepEqual(SCENARIOS.filter((scenario) => scenario.option).map((scenario) => scenario.option), [ 'precedence', 'render' ]);
});

test('the scenario of the precedence lets a foreign message and an own finding meet at two entries', () => {
  const scenario = SCENARIOS.find((candidate) => candidate.option === 'precedence');

  // Only this scenario runs the foreign plugin. The states of the sketch stay as they are.
  assert.deepEqual(SCENARIOS.filter((candidate) => candidate.foreignSender), [ scenario ]);

  // The lint rule reports the missing annotation ID as an error. The
  // terminology check reports the inactive code as a warning.
  assert.deepEqual(scenario.diagram, { missingId: true, inactiveCode: true });
  assert.equal(scenario.select, 'first');
  assert.ok(Object.values(ENTRIES).includes(scenario.showEntry));
});

test('the scenario of the render hook shows a banner and a toast at once', () => {
  const scenario = SCENARIOS.find((candidate) => candidate.option === 'render');

  assert.equal(scenario.serverUnreachable, true);
  assert.equal(scenario.diagram.unparsable, true);
});

// The control "Precedence" ----------------------------------------------------

test('the control "Precedence" offers every strategy of the library and one function', () => {
  const strategies = Object.values(PANEL_PRECEDENCES);

  assert.deepEqual(PRECEDENCES.map((option) => option.id), [ ...strategies, 'host-rule' ]);

  for (const option of PRECEDENCES) {
    assert.ok(option.label, `${option.id} has a label`);
    assert.ok(option.hint, `${option.id} has a hint`);

    // The library accepts the value as its option `precedence`.
    assert.equal(normalizePrecedence(option.value), option.value);

    if (strategies.includes(option.id)) {
      assert.equal(option.value, option.id);
    }
  }

  assert.equal(findPrecedence('host-rule').value, hostRule);
});

test('the control "Precedence" starts with the default of the library', () => {
  assert.equal(DEFAULT_PRECEDENCE, DEFAULT_PANEL_PRECEDENCE);
  assert.equal(findPrecedence(null).id, DEFAULT_PANEL_PRECEDENCE);
  assert.equal(findPrecedence('does-not-exist').id, DEFAULT_PANEL_PRECEDENCE);
  assert.equal(findPrecedence('merge').id, 'merge');
  assert.match(findPrecedence(DEFAULT_PANEL_PRECEDENCE).label, /default/);
});

test('the function of the host merges at the coding and keeps an own error in front of a weaker foreign message', () => {
  const finding = (key, severity, entryId) => ({
    key,
    severity,
    scope: { type: 'entry', elementId: 'A', entryId },
    message: `${key} (synthetic)`
  });

  const shows = (entryId, foreign, own) => applyPrecedence(hostRule, { entryId, element: null, foreign: [ foreign ], own: [ own ] });

  const foreignError = finding('foreign-error', 'error', ENTRIES.CODING);
  const ownWarning = finding('own-warning', 'warning', ENTRIES.CODING);

  assert.deepEqual(shows(ENTRIES.CODING, foreignError, ownWarning), [ foreignError, ownWarning ]);

  const foreignWarning = finding('foreign-warning', 'warning', ENTRIES.ANNOTATION_ID);
  const ownError = finding('own-error', 'error', ENTRIES.ANNOTATION_ID);

  assert.deepEqual(shows(ENTRIES.ANNOTATION_ID, foreignWarning, ownError), [ ownError ]);

  // No answer of the function means the default of the library.
  const foreignTie = finding('foreign-tie', 'error', ENTRIES.ANNOTATION_ID);

  assert.deepEqual(shows(ENTRIES.ANNOTATION_ID, foreignTie, ownError), [ foreignTie ]);
});

// The control "Host rendering" -----------------------------------------------

test('the control "Host rendering" switches between the default notice and the hooks of the host', () => {
  assert.deepEqual(RENDERINGS.map(({ id, hook }) => [ id, hook ]), [ [ 'default', false ], [ 'custom', true ] ]);

  for (const option of RENDERINGS) {
    assert.ok(option.label, `${option.id} has a label`);
    assert.ok(option.hint, `${option.id} has a hint`);
  }

  assert.equal(DEFAULT_RENDERING, 'default');
  assert.equal(findRendering(null).id, 'default');
  assert.equal(findRendering('does-not-exist').id, 'default');
  assert.equal(findRendering('custom').hook, true);
});

test('the shell has a labelled control for each option', async () => {
  const html = await readFile(path.join(demoDir, 'index.html'), 'utf8');

  for (const [ id, label ] of [ [ 'demo-precedence', 'Precedence' ], [ 'demo-render', 'Host rendering' ] ]) {
    assert.match(html, new RegExp(`<label[^>]*>\\s*<span>${label}</span>\\s*<select id="${id}"></select>\\s*</label>`));
  }
});

// Without an icon the browser asks the host for /favicon.ico and reports a 404.
test('the page brings its icon along', async () => {
  const html = await readFile(path.join(demoDir, 'index.html'), 'utf8');

  assert.match(html, /<link rel="icon" href="data:image\/svg\+xml,[^"<>]+" \/>/);
});

// The view of the diagram -------------------------------------------------------

// What `canvas.viewbox()` returns after `canvas.zoom('fit-viewport', 'auto')` for the
// BPMN diagram of the demo, which is 596 pixels wide.
function fitted(width, height = 390) {
  const inner = { x: 62, y: 160, width: 596, height: 80 };
  const scale = Math.min(1, width / inner.width);

  return {
    x: inner.x + inner.width / 2 - width / scale / 2,
    y: inner.y + inner.height / 2 - height / scale / 2,
    width: width / scale,
    height: height / scale,
    scale,
    inner,
    outer: { width, height }
  };
}

test('a diagram that is free of the palette keeps its view', () => {
  assert.equal(besidePalette(fitted(880), 114), null);
  assert.equal(besidePalette(fitted(1500), 68), null);
});

test('a diagram behind the palette moves into the room beside it', () => {
  for (const width of [ 623, 560, 760 ]) {
    const { inner, ...before } = fitted(width);
    const view = besidePalette({ inner, ...before }, 114);
    const scale = width / view.width;

    const left = (inner.x - view.x) * scale;
    const right = width - left - inner.width * scale;

    assert.ok(left > 114, `the diagram starts at ${left} of ${width} pixels`);
    assert.ok(right > 0, `the diagram ends ${-right} pixels behind the edge`);
    assert.ok(scale <= 1, 'the diagram is not enlarged');

    // The height follows the scale and the middle stays.
    assert.ok(Math.abs(view.height * scale - before.outer.height) < 1e-6);
    assert.ok(Math.abs(view.y + view.height / 2 - (inner.y + inner.height / 2)) < 1e-6);
  }
});

// The displays (issue #66) ------------------------------------------------------

const RECOMMENDED = findScenario('recommended');

const every = (value) => Object.fromEntries(Object.keys(readDisplays()).map((name) => [ name, value ]));

test('the file and the toast of the demo are those of the integration guide', async () => {
  const samples = path.resolve(demoDir, '..', 'examples', 'integration');

  const read = (...file) => readFile(path.join(...file), 'utf8');

  assert.equal(await read(demoDir, 'src', 'diagnostics.json'), await read(samples, 'diagnostics.json'));

  const code = (source) => source.slice(source.indexOf('// #region toast'));

  const sample = code(await read(samples, 'import-toast.js'))
    .replace("'@forschungsgruppe-digital-health/bpm-plus-diagnostics'", "'../../src/core/index.js'")
    .replace("'@forschungsgruppe-digital-health/bpm-plus-diagnostics/host'", "'../../src/host/index.js'");

  assert.equal(code(await read(demoDir, 'src', 'import-toast.js')), sample);
});

test('each display switch of the library has one control with the number of the sketch', async () => {
  assert.deepEqual(SWITCHES.map(({ name }) => name).sort(), Object.keys(readDisplays()).sort());

  // The panel shows the numbers 4 to 7.
  assert.deepEqual(SWITCHES.map(({ label }) => label.match(/^\d/)[0]), [ '1', '2', '3', '4', '8', '9' ]);

  const html = await readFile(path.join(demoDir, 'index.html'), 'utf8');

  assert.match(html, /role="group" aria-labelledby="demo-displays-label">\s*<span id="demo-displays-label"[^>]*>Displays<\/span>\s*<span id="demo-displays"/);
  assert.match(html, /<label[^>]*>\s*<input type="checkbox" id="demo-list-collapsed" \/>\s*<span>List starts collapsed<\/span>\s*<\/label>/);
});

test('one scenario starts with the recommended set, every other one with all displays', () => {
  assert.deepEqual(SCENARIOS.filter((scenario) => scenario.recommended), [ RECOMMENDED ]);

  assert.deepEqual(configOf(RECOMMENDED), recommended);
  assert.equal(recommended.findingsList.collapsed, false);

  // The recommended set is the default of the library (issue #72).
  assert.deepEqual(configOf(RECOMMENDED).displays, readDisplays());
  assert.deepEqual(readDisplays(), { ...every(true), banner: false, toast: false, counter: false });

  // It shows the findings of "All states", so the two can be compared.
  const { diagram, serverUnreachable, select, showEntry } = findScenario('all');

  assert.deepEqual([ RECOMMENDED.diagram, RECOMMENDED.serverUnreachable, RECOMMENDED.select, RECOMMENDED.showEntry ],
    [ diagram, serverUnreachable, select, showEntry ]);

  for (const scenario of SCENARIOS.filter((candidate) => candidate !== RECOMMENDED)) {
    assert.deepEqual(configOf(scenario), {
      displays: every(true),
      findingsList: { collapsible: true, collapsed: false }
    }, scenario.id);
  }
});

test('a choice of the user wins over the base of every scenario', () => {
  const choices = { displays: { banner: false, counter: true }, collapsed: true };

  assert.deepEqual(configOf(findScenario('1'), choices), {
    displays: { ...every(true), banner: false },
    findingsList: { collapsible: true, collapsed: true }
  });

  assert.deepEqual(configOf(RECOMMENDED, choices), {
    displays: { ...every(true), banner: false, toast: false },
    findingsList: { collapsible: true, collapsed: true }
  });

  // The switches turn on what the set leaves off.
  assert.deepEqual(configOf(RECOMMENDED, { displays: { banner: true, toast: true, counter: true } }), {
    displays: every(true),
    findingsList: { collapsible: true, collapsed: false }
  });

  // The choices of one scenario never change the base.
  assert.deepEqual(configOf(RECOMMENDED), recommended);
});

test('the address carries the choices that differ from the base', () => {
  const all = findScenario('all');

  const parametersOf = (scenario, choices) => Object.fromEntries(
    Object.entries(describeDisplays(scenario, choices).parameters).filter(([ , value ]) => value !== null)
  );

  assert.deepEqual(parametersOf(all, noChoices()), {});
  assert.deepEqual(parametersOf(RECOMMENDED, noChoices()), {});

  const choices = { displays: { toast: false, counter: true, markers: true }, collapsed: true };

  assert.deepEqual(parametersOf(all, choices), { toast: 'off', [LIST_PARAMETER]: 'collapsed' });
  assert.deepEqual(parametersOf(RECOMMENDED, choices), { counter: 'on', [LIST_PARAMETER]: 'collapsed' });
  assert.deepEqual(parametersOf(RECOMMENDED, { displays: { markers: false } }), { markers: 'off' });
  assert.deepEqual(parametersOf(all, { displays: {}, collapsed: false }), {});

  // The address brings the same configuration back.
  const search = new URLSearchParams(parametersOf(RECOMMENDED, choices));

  assert.deepEqual(configOf(RECOMMENDED, readChoices(search)), configOf(RECOMMENDED, choices));

  // A wrong value never reaches the library. It would throw there.
  assert.deepEqual(readChoices(new URLSearchParams('banner=no&toast=&ribbon=off&list=open&markers=off')), {
    displays: { markers: false }
  });
});

test('the shell names the displays that the user switched on and off', () => {
  const on = (scenario, displays) => describeDisplays(scenario, { displays }).switchedOn;
  const off = (scenario, displays) => describeDisplays(scenario, { displays }).switchedOff;

  assert.deepEqual(off(findScenario('all'), {}), []);
  assert.deepEqual(off(findScenario('all'), { toast: false }), [ '9 Toast' ]);

  // The counter goes with the markers.
  assert.deepEqual(off(findScenario('all'), { markers: false }), [ '2 Markers', '3 Counter' ]);

  assert.deepEqual(on(findScenario('all'), { toast: true }), []);

  // Banner, counter and toast are off in the file. Its hint says so.
  assert.deepEqual(off(RECOMMENDED, {}), []);
  assert.deepEqual(on(RECOMMENDED, {}), []);
  assert.deepEqual(off(RECOMMENDED, { counter: false }), []);
  assert.deepEqual(on(RECOMMENDED, { counter: true, toast: true }), [ '3 Counter', '9 Toast' ]);
  assert.deepEqual(off(RECOMMENDED, { findingsList: false }), [ '8 List' ]);
});

// The synthetic foreign plugin ------------------------------------------------

const businessObject = (attributes, type = 'bpmn:Task') => ({
  get: (name) => attributes[name],
  $instanceOf: (candidate) => candidate === type
});

test('the foreign plugin claims the entries of the own findings with the opposite severity', () => {
  const diagnostics = readForeignDiagnostics(businessObject({ [CODING]: INACTIVE_CODE }));

  // The own finding at "Annotation ID" is an error. The one at "Coding" is a warning.
  assert.deepEqual(diagnostics, {
    [ENTRIES.ANNOTATION_ID]: { severity: 'warning', message: FOREIGN_ID_MESSAGE },
    [ENTRIES.CODING]: { severity: 'error', message: FOREIGN_CODING_MESSAGE }
  });

  for (const message of [ FOREIGN_ID_MESSAGE, FOREIGN_CODING_MESSAGE ]) {
    assert.match(message, SYNTHETIC);
    assert.match(message, /^Foreign plugin: /);
  }

  assert.deepEqual(readForeignDiagnostics(businessObject({ [CODING]: 'DEMO-001', [ANNOTATION_ID]: 'a' })), {});
  assert.deepEqual(readForeignDiagnostics(businessObject({})), {});
});

test('the foreign plugin sends its map for the element that the panel shows', () => {
  const module = createForeignSenderModule('bpmn:Task');

  assert.deepEqual(module.__init__, [ 'demoForeignSender' ]);

  const [ , ForeignSender ] = module.demoForeignSender;

  assert.deepEqual(ForeignSender.$inject, [ 'eventBus', 'selection' ]);

  const listeners = [];
  const fired = [];

  let selected = [];

  new ForeignSender(
    { on: (events, listener) => listeners.push({ events, listener }), fire: (...args) => fired.push(args) },
    { get: () => selected }
  );

  assert.deepEqual(listeners.map(({ events }) => events), [ [ 'selection.changed', 'elements.changed' ] ]);

  const send = () => {
    listeners[0].listener();

    return fired.pop();
  };

  const task = { businessObject: businessObject({ [CODING]: INACTIVE_CODE, [ANNOTATION_ID]: 'a' }) };

  selected = [ task ];

  assert.deepEqual(send(), [ 'propertiesPanel.setDiagnostics', {
    diagnostics: { [ENTRIES.CODING]: { severity: 'error', message: FOREIGN_CODING_MESSAGE } }
  } ]);

  // No element, several elements and an element of another type get an empty map.
  for (const selection of [ [], [ task, task ], [ { businessObject: businessObject({ [CODING]: INACTIVE_CODE }, 'bpmn:StartEvent') } ] ]) {
    selected = selection;

    assert.deepEqual(send(), [ 'propertiesPanel.setDiagnostics', { diagnostics: {} } ]);
  }
});

test('the shell imports every stylesheet of the library', async () => {
  const pkg = JSON.parse(await readFile(path.join(demoDir, '..', 'package.json'), 'utf8'));
  const main = await readFile(path.join(demoDir, 'src', 'main.js'), 'utf8');

  const exported = Object.values(pkg.exports).filter((target) => typeof target === 'string' && target.endsWith('.css'));
  const imported = [ ...main.matchAll(/^import '\.\.\/\.\.\/(src\/[^']+\.css)';$/gm) ].map(([ , file ]) => `./${file}`);

  assert.ok(exported.includes('./src/properties-panel/properties-panel.css'));
  assert.deepEqual(imported.sort(), exported.sort());
});

test('the foreign plugin imports nothing from the library', async () => {
  const source = await readFile(path.join(demoDir, 'src', 'foreign-sender.js'), 'utf8');

  const imports = [ ...source.matchAll(/^import [^;]*? from '([^']+)';$/gms) ].map(([ , from ]) => from);

  assert.deepEqual(imports, [ './data.js' ]);
});

async function sourceFiles(dir) {
  const files = [];

  for (const item of await readdir(dir, { withFileTypes: true })) {
    if (item.name === 'node_modules' || item.name === 'dist') {
      continue;
    }

    const file = path.join(dir, item.name);

    if (item.isDirectory()) {
      files.push(...await sourceFiles(file));
    } else if (/\.(html|css|js|mjs)$/.test(item.name)) {
      files.push(file);
    }
  }

  return files;
}

// XML namespaces are names, not addresses. Nothing is loaded from them.
const NAMESPACE_HOSTS = [ 'www.omg.org', 'example.org' ];

test('the demo loads nothing from another host', async () => {
  const self = fileURLToPath(import.meta.url);

  for (const file of await sourceFiles(demoDir)) {
    if (file === self) {
      continue;
    }

    const content = await readFile(file, 'utf8');
    const name = path.relative(demoDir, file);

    for (const [ url, host ] of content.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
      assert.ok(
        NAMESPACE_HOSTS.includes(host) || host === 'localhost' || host === '127.0.0.1',
        `${name} names ${url}`
      );
    }

    assert.doesNotMatch(content, /@import\s+url\(|<link[^>]+href="(https?:)?\/\//i, `${name} links an external resource`);
  }
});
