// One foreign message at a field and at the entry of its group, in the real
// panel (issue #84).
//
// The group shows its dot only if one of its own entries has a message. An
// extension with a field deeper inside therefore reports its text twice. The
// panel shows both. The list, the marker and the counter show one problem.
import { afterEach, describe, expect, it } from 'vitest';

import { TextFieldEntry } from '@bpmn-io/properties-panel';
import { h } from '@bpmn-io/properties-panel/preact';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import '@bpmn-io/properties-panel/assets/properties-panel.css';

import { SET_DIAGNOSTICS_EVENT, SET_ERRORS_EVENT } from '../../src/properties-panel/index.js';

import { bootstrapBpmnHost, hasSetDiagnostics, removeHosts, settle, waitFor } from './matrix/support/host.js';

// The id of the group sorts before the id of the field. So the test sees
// whether the panel decides or the order of the ids.
const GROUP = 'synthetic-group';
const FIELD = 'synthetic-search';

const TEXT = 'Synthetic server is not reachable.';
const OTHER = 'Synthetic value is not valid.';

afterEach(removeHosts);

/**
 * An extension with one group. Its only entry holds a field.
 *
 * @param {'around' | 'none'} outer   whether the entry of the group has an element of its own around the field
 * @param {boolean} withField
 */
function createExtension(outer, withField) {
  const field = (element) => h(TextFieldEntry, {
    element,
    id: FIELD,
    label: 'Search',
    getValue: () => '',
    setValue() {},
    debounce: (callback) => callback
  });

  const GroupEntry = ({ element, id }) => (outer === 'around'
    ? h('div', { 'data-entry-id': id }, h('p', null, 'Synthetic list'), withField ? field(element) : null)
    : field(element));

  function SyntheticProvider(propertiesPanel) {
    propertiesPanel.registerProvider(500, this);
  }

  SyntheticProvider.$inject = [ 'propertiesPanel' ];

  SyntheticProvider.prototype.getGroups = () => (groups) => [
    ...groups,
    { id: GROUP, label: 'Synthetic group', entries: [ { id: GROUP, component: GroupEntry } ] }
  ];

  return { __init__: [ 'syntheticProvider' ], syntheticProvider: [ 'type', SyntheticProvider ] };
}

async function bootstrap({ outer = 'around', withField = true } = {}) {
  const host = await bootstrapBpmnHost({
    modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, createExtension(outer, withField) ],
    withPanel: true
  });

  const shown = [];

  // A listener that returns a value ends the event. The panel would not see it.
  host.eventBus.on('propertiesPanel.showEntry', ({ id }) => {
    shown.push(id);
  });

  await host.select('Task_1', 'Synthetic task');
  await waitFor(() => host.panel.querySelector(`[data-group-id="group-${GROUP}"]`));

  const group = host.panel.querySelector(`[data-group-id="group-${GROUP}"]`);

  return {
    ...host,
    shown,
    dot: () => group.querySelector('.bio-properties-panel-dot--error'),
    isOpen: () => group.querySelector('.bio-properties-panel-group-entries').classList.contains('open'),
    input: () => host.panelEntry(FIELD).querySelector('input'),
    chip: () => host.findings.querySelector('.bpd-list__filter--error .bpd-list__filter-label').textContent,
    setErrors: (errors) => host.eventBus.fire(SET_ERRORS_EVENT, { errors })
  };
}

const ORDERS = [
  [ 'the group first', { [GROUP]: TEXT, [FIELD]: TEXT } ],
  [ 'the field first', { [FIELD]: TEXT, [GROUP]: TEXT } ]
];

describe('a foreign message at a field and at the entry of its group', () => {

  describe.each(ORDERS)('%s', (order, errors) => {

    it.each([ 'around', 'none' ])('is one row that opens the field in a closed group (entry of the group: %s)', async (outer) => {
      const host = await bootstrap({ outer });

      expect(host.dot()).toBeNull();
      expect(host.isOpen()).toBe(false);

      host.setErrors(errors);

      await waitFor(() => host.dot() && host.panelMessage(FIELD) === TEXT);
      await settle();

      // The panel shows both. The dot comes from the entry of the group.
      expect(host.dot()).not.toBeNull();
      expect(host.panelMessage(FIELD)).toBe(TEXT);

      // Every other display shows one problem.
      expect(host.rows()).toHaveLength(1);
      expect(host.chip()).toBe('1 error');
      expect(host.counter().textContent).toBe('1 error');
      expect(host.markerOf('Task_1').querySelectorAll('.bpd-marker__item')).toHaveLength(1);

      host.rows()[0].querySelector('button').click();

      await waitFor(() => document.activeElement === host.input());

      expect(host.shown).toEqual([ FIELD ]);
      expect(host.isOpen()).toBe(true);
    });
  });

  it('leads to the entry of the group while the panel renders no field', async () => {
    const host = await bootstrap({ withField: false });

    host.setErrors({ [FIELD]: TEXT, [GROUP]: TEXT });

    await waitFor(() => host.rows().length === 1);

    host.rows()[0].querySelector('button').click();

    await waitFor(() => host.shown.length === 1);

    expect(host.shown).toEqual([ GROUP ]);
  });

  it('keeps the row, the message and the dot as long as their entry is left', async () => {
    const host = await bootstrap();

    host.setErrors({ [GROUP]: TEXT, [FIELD]: TEXT });

    await waitFor(() => host.dot() && host.panelMessage(FIELD) === TEXT);

    const [ row ] = host.rows();

    // The message of the field goes away.
    host.setErrors({ [GROUP]: TEXT });

    await waitFor(() => host.panelMessage(FIELD) === null);

    expect(host.rows()).toEqual([ row ]);
    expect(host.dot()).not.toBeNull();

    // The other way round.
    host.setErrors({ [FIELD]: TEXT });

    await waitFor(() => host.panelMessage(FIELD) === TEXT && !host.dot());

    expect(host.rows()).toHaveLength(1);

    host.setErrors({});

    await waitFor(() => host.panelMessage(FIELD) === null);

    expect(host.rows()).toEqual([]);
    expect(host.markerOf('Task_1')).toBeNull();
  });

  it('keeps two rows for two texts', async () => {
    const host = await bootstrap();

    host.setErrors({ [GROUP]: TEXT, [FIELD]: OTHER });

    await waitFor(() => host.dot() && host.panelMessage(FIELD) === OTHER);

    expect(host.rows()).toHaveLength(2);
    expect(host.chip()).toBe('2 errors');
    expect(host.counter().textContent).toBe('2 errors');
  });

  // The panels of the `lowest` set know neither a warning nor an action.
  it.skipIf(!hasSetDiagnostics)('keeps the action of one of the two in the panel', async () => {
    const host = await bootstrap();

    let calls = 0;

    host.eventBus.fire(SET_DIAGNOSTICS_EVENT, {
      diagnostics: {
        [GROUP]: { severity: 'warning', message: TEXT },
        [FIELD]: { severity: 'warning', message: TEXT, action: { label: 'Retry', onClick: () => calls++ } }
      }
    });

    await waitFor(() => host.panelEntry(FIELD).querySelector('.bio-properties-panel-diagnostic-action'));

    expect(host.rows()).toHaveLength(1);
    expect(host.diagnostics.getAll()[0].action.label).toBe('Retry');

    host.panelEntry(FIELD).querySelector('.bio-properties-panel-diagnostic-action').click();

    expect(calls).toBe(1);
  });
});
