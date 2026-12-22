// Static checks of the demo. They need no browser.
//
// - Every state of the sketch has a scenario.
// - The demo data is recognisable as synthetic.
// - The demo loads nothing from another host.
//
// `scripts/screenshots.mjs` checks the rendered states in a browser.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { DEMO_HOST, ENTRIES, INACTIVE_CODE, OUTDATED_VERSION_CODE, createBpmnXml, createDmnXml } from '../src/data.js';
import { EMPTY_ENTRY_MESSAGE, REQUIRES_ID_MESSAGE, bpmnLint, dmnLint } from '../src/lint.js';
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
});

test('every text of a finding is recognisable as synthetic', () => {
  const messages = [
    ...checkCodings(
      [ { id: 'A', coding: INACTIVE_CODE }, { id: 'B', coding: OUTDATED_VERSION_CODE } ],
      { useCode() {} }
    ).map((finding) => finding.message),
    ...checkServer({ reachable: false, retry() {} }).map((finding) => finding.message),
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
