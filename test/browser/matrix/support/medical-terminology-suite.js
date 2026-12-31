// The checks of matrix case c. They run against a driver.
//
// - `case-c-medical-terminology.test.js` drives the test double.
// - `case-c-medical-terminology.real.test.js` drives the real extension.
//
// Both stand for an extension with the older hook `usePropertiesPanelErrors`.
// `medical-terminology-events.js` turns its error event into findings.
//
// A driver hides how a search fails. The checks only look at what a host
// sees: the properties panel, the banner and the findings.
import { afterEach, describe, expect, it } from 'vitest';

import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';

import MedicalTerminologyProducerModule, {
  SOURCE as TERMINOLOGY_SOURCE
} from './medical-terminology-events.js';

import '../../../../src/properties-panel/properties-panel.css';

import {
  bootstrapBpmnHost,
  entryFinding,
  hasSetDiagnostics,
  panelIcons,
  removeHosts,
  settle,
  waitFor
} from './host.js';

const SEARCH_ENTRY = 'annotation-search';
const LIST_ENTRY = 'medical-terminology';

const OWN_NAME = 'Synthetic error own:name.';
const OWN_ID = 'Synthetic error own:id.';

const requestError = (kind, status) => ({
  message: `Synthetic terminology failure (${kind}).`,
  kind,
  host: 'tx.example.test',
  ...(status === undefined ? {} : { status })
});

/**
 * @typedef {Object} TerminologyDriver
 * @property {() => Object[]} modules   the modules of the extension, fresh per editor
 * @property {Object} [config]   further bpmn-js options, for example `moddleExtensions`
 * @property {(host: Object) => Promise<void>} open   select the task and bring the search of the extension up
 * @property {(host: Object, error: Object) => Promise<void>} failSearch   run a search that fails with the error
 * @property {(host: Object) => Promise<void>} clearSearch   discard the failed search
 * @property {(host: Object) => boolean} isOpen   whether the entry of the extension is mounted
 * @property {(error: Object) => string} inlineMessage   the text that the extension shows at the search
 * @property {(properties: Object) => Object} createError   an error with `kind`, `host` and `status`
 */

/**
 * @param {string} title
 * @param {() => TerminologyDriver} createDriver
 */
export function describeMedicalTerminologyCase(title, createDriver) {

  afterEach(removeHosts);

  async function bootstrap({ panel, modules = [] } = {}) {
    const driver = createDriver();

    const host = await bootstrapBpmnHost({
      modules: [ BpmnPropertiesPanelModule, BpmnPropertiesProviderModule, ...driver.modules(), ...modules ],
      withPanel: true,
      config: {
        ...driver.config,
        bpmPlusDiagnostics: panel ? { propertiesPanel: panel } : {}
      }
    });

    const fail = (kind, status) => {
      const error = driver.createError(requestError(kind, status));

      return driver.failSearch(host, error).then(() => driver.inlineMessage(error));
    };

    return { ...host, driver, fail };
  }

  describe(title, () => {

    describe('panel errors through propertiesPanel.setErrors (K2)', () => {

      it('keeps the errors of the extension while the own findings change', async () => {
        const host = await bootstrap();

        host.diagnostics.set('sample', [ entryFinding('own:name', 'Task_1', 'name') ]);

        await host.driver.open(host);
        await waitFor(() => host.panelMessage('name') === OWN_NAME);

        const inline = await host.fail('server', 503);

        await waitFor(() => host.panelMessage(SEARCH_ENTRY) === inline);
        await settle();

        // Both senders show their message.
        expect(host.panelMessage('name')).toBe(OWN_NAME);
        expect(host.panelMessage(SEARCH_ENTRY)).toBe(inline);

        // Each message has the icon of its severity, also the foreign one (issue #73).
        expect(new Set(panelIcons(host.panel))).toEqual(new Set([ 'error: library' ]));

        // The extension publishes the search error at the search and at its
        // list entry. It is one finding of the source `external` with both
        // entries (issue #84).
        expect(host.diagnostics.getBySource('external')).toMatchObject([
          { severity: 'error', message: inline, scope: { type: 'entry', elementId: 'Task_1' } }
        ]);

        expect(host.diagnostics.getBySource('external')[0].panelEntries.map((part) => part.scope.entryId).sort())
          .toEqual([ SEARCH_ENTRY, LIST_ENTRY ]);

        // The own findings change. The adapter sends a new map. The errors of
        // the extension are still in it.
        host.diagnostics.set('sample', [
          entryFinding('own:name', 'Task_1', 'name'),
          entryFinding('own:id', 'Task_1', 'id')
        ]);

        await waitFor(() => host.panelMessage('id') === OWN_ID);
        await settle();

        expect(host.panelMessage(SEARCH_ENTRY)).toBe(inline);
        expect(host.panelMessage('name')).toBe(OWN_NAME);

        host.diagnostics.clear('sample');

        await waitFor(() => host.panelMessage('name') === null && host.panelMessage('id') === null);
        await settle();

        expect(host.panelMessage(SEARCH_ENTRY)).toBe(inline);
        expect(host.diagnostics.getAll().every((finding) => finding.source === 'external')).toBe(true);

        // The extension withdraws its error. Nothing stays behind.
        await host.driver.clearSearch(host);

        await waitFor(() => host.panelMessage(SEARCH_ENTRY) === null);
        await settle();

        expect(host.diagnostics.getAll()).toEqual([]);

        // The panel never rendered a partial foreign map.
        expect(host.panelEvents.filter((event) => !event.own)).toEqual([]);

        // The exchange between the hook and the adapter came to rest.
        const count = host.panelEvents.length;

        await settle();

        expect(host.panelEvents).toHaveLength(count);
      });

      it('shows the error of the extension as the badge of its group (sketch number 4)', async () => {
        const host = await bootstrap();

        await host.driver.open(host);

        const header = () => host.panel.querySelector(
          '[data-group-id="group-medical-terminology"] .bio-properties-panel-group-header'
        );

        expect(header().querySelector('.bio-properties-panel-dot--error')).toBeNull();

        await host.fail('server', 503);

        await waitFor(() => header().querySelector('.bio-properties-panel-dot--error'));

        await host.driver.clearSearch(host);

        await waitFor(() => !header().querySelector('.bio-properties-panel-dot--error'));
      });

      it('shows one problem of the extension once and leads to the search (issue #84)', async () => {
        const host = await bootstrap();

        await host.driver.open(host);

        const shown = [];

        host.eventBus.on('propertiesPanel.showEntry', ({ id }) => {
          shown.push(id);
        });

        const inline = await host.fail('server', 503);

        await waitFor(() => host.panelMessage(SEARCH_ENTRY) === inline && host.rows().length > 0);
        await settle();

        expect(host.rows().map((row) => row.querySelector('.bpd-list__message').textContent)).toEqual([ inline ]);
        expect(host.counter().textContent).toBe('1 error');
        expect(host.markerOf('Task_1').querySelectorAll('.bpd-marker__item')).toHaveLength(1);

        // The panel still has the error at the list entry. The dot of the group comes from it.
        expect(host.get('bpmPlusDiagnosticsPanelAdapter').getDiagnostics()).toMatchObject({
          [SEARCH_ENTRY]: { severity: 'error', message: inline },
          [LIST_ENTRY]: { severity: 'error', message: inline }
        });

        host.rows()[0].querySelector('button').click();

        await waitFor(() => shown.length === 1);

        expect(shown).toEqual([ SEARCH_ENTRY ]);

        await host.driver.clearSearch(host);

        await waitFor(() => host.rows().length === 0);
      });

      // On a panel with `setDiagnostics` a foreign `setErrors` event replaces
      // every diagnostic with plain errors. The warning would be lost.
      it.skipIf(!hasSetDiagnostics)('keeps an own warning that the extension would overwrite', async () => {
        const host = await bootstrap();

        host.diagnostics.set('sample', [ entryFinding('own:name', 'Task_1', 'name', 'warning') ]);

        await host.driver.open(host);
        await waitFor(() => host.panelMessage('name', 'warning') === 'Synthetic warning own:name.');

        const inline = await host.fail('timeout');

        await waitFor(() => host.panelMessage(SEARCH_ENTRY) === inline);
        await settle();

        expect(host.panelMessage('name', 'warning')).toBe('Synthetic warning own:name.');
        expect(host.panelEntry('name').classList.contains('has-warning')).toBe(true);
        expect(host.panelMessage('name')).toBeNull();
      });

      it('leaves nothing stale behind when the entry of the extension unmounts', async () => {
        const host = await bootstrap();

        host.diagnostics.set('sample', [ entryFinding('own:name', 'Task_1', 'name') ]);

        await host.driver.open(host);

        const inline = await host.fail('server', 503);

        await waitFor(() => host.panelMessage(SEARCH_ENTRY) === inline);

        // The panel shows the process. The process has no terminology entry.
        host.get('selection').select(null);

        await waitFor(() => !host.driver.isOpen(host));
        await settle();

        expect(host.diagnostics.getBySource('external')).toEqual([]);
        expect(host.panel.querySelectorAll('.bio-properties-panel-error')).toHaveLength(0);

        // Back at the task the own finding shows again.
        await host.select('Task_1', 'Synthetic task');
        await waitFor(() => host.panelMessage('name') === OWN_NAME);
      });
    });

    describe('banner from medicalTerminology.error (sketch number 1)', () => {

      const banners = () => [ ...document.querySelectorAll('.bpd-notice--banner') ];

      it('shows one banner for an outage and keeps the inline error', async () => {
        const host = await bootstrap({ modules: [ MedicalTerminologyProducerModule ] });

        await host.driver.open(host);

        expect(banners()).toHaveLength(0);

        const inline = await host.fail('network');

        await waitFor(() => banners().length === 1);

        // A temporary outage is a warning. It is announced politely.
        expect(host.banner.element.getAttribute('role')).toBe('status');
        expect(host.banner.getFinding()).toMatchObject({
          key: 'network:tx.example.test',
          source: TERMINOLOGY_SOURCE,
          severity: 'warning',
          scope: { type: 'application' }
        });
        expect(host.banner.element.querySelector('.bpd-notice__text').textContent).toContain('tx.example.test');

        // The extension still shows its own text at the search.
        await waitFor(() => host.panelMessage(SEARCH_ENTRY) === inline);

        // The findings list names the outage once. It has no element.
        expect(host.row('network:tx.example.test')).not.toBeNull();
        expect(host.diagnostics.getBySource(TERMINOLOGY_SOURCE)).toHaveLength(1);

        // The outage is an application finding. It gets no marker. The inline
        // error of the extension is a panel message of the task. As a finding
        // of the source `external` it marks the task.
        await waitFor(() => host.diagnostics.getBySource('external').length > 0);

        expect(host.markers()).toHaveLength(1);
        expect(host.markerOf('Task_1')).not.toBeNull();
        expect(host.canvas.querySelectorAll(`.bpd-marker__item[data-source="${TERMINOLOGY_SOURCE}"]`)).toHaveLength(0);

        // The same cause again. Still one banner and one finding.
        const first = host.banner.element.firstElementChild;

        await host.fail('network');
        await settle();

        expect(banners()).toHaveLength(1);
        expect(host.banner.element.firstElementChild).toBe(first);
        expect(host.diagnostics.getBySource(TERMINOLOGY_SOURCE)).toHaveLength(1);
      });

      it('lets the more severe cause win and announces it as an alert', async () => {
        const host = await bootstrap({ modules: [ MedicalTerminologyProducerModule ] });

        await host.driver.open(host);

        await host.fail('timeout');

        await waitFor(() => banners().length === 1);

        expect(host.banner.getFinding().severity).toBe('warning');

        await host.fail('authorization', 401);

        await waitFor(() => host.banner.getFinding().key === 'authorization:tx.example.test');

        expect(banners()).toHaveLength(1);
        expect(host.banner.element.getAttribute('role')).toBe('alert');
        expect(host.banner.getFinding().severity).toBe('error');
        expect(host.diagnostics.getBySource(TERMINOLOGY_SOURCE)).toHaveLength(2);
      });

      it('shows no banner for a failure that concerns the running search only', async () => {
        const host = await bootstrap({ modules: [ MedicalTerminologyProducerModule ] });

        await host.driver.open(host);

        const inline = await host.fail('server', 404);

        await waitFor(() => host.panelMessage(SEARCH_ENTRY) === inline);
        await settle();

        expect(banners()).toHaveLength(0);
        expect(host.diagnostics.getBySource(TERMINOLOGY_SOURCE)).toEqual([]);
      });

      it.skipIf(!hasSetDiagnostics)('mirrors the outage as a hint at an entry (sketch number 7)', async () => {
        const host = await bootstrap({
          modules: [ MedicalTerminologyProducerModule ],
          panel: { mirror: { source: TERMINOLOGY_SOURCE, entryIds: [ 'name' ] } }
        });

        await host.driver.open(host);

        const inline = await host.fail('network');

        await waitFor(() => host.panelMessage('name', 'info') !== null);
        await waitFor(() => host.panelMessage(SEARCH_ENTRY) === inline);

        expect(host.panelMessage('name', 'info')).toContain('tx.example.test');
        expect(new Set(panelIcons(host.panel))).toEqual(new Set([ 'info: library', 'error: library' ]));

        // The hint is no second finding. The banner still has one cause.
        expect(host.diagnostics.getBySource(TERMINOLOGY_SOURCE)).toHaveLength(1);
        expect(banners()).toHaveLength(1);
      });
    });
  });
}
