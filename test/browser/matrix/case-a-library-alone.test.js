// Integration matrix, case a: this library alone.
//
// The editor is bpmn-js with the modules of this library and nothing else. It
// has no properties panel and no lint plugin. The case proves the basic
// function and K4 for a host without the optional peers.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { userEvent } from 'vitest/browser';

import { SERVICES } from '../../../src/core/index.js';

import BpmnlintSourceModule from '../../../src/bpmnlint/index.js';
import CanvasModule from '../../../src/canvas/index.js';
import FindingsListModule from '../../../src/findings-list/index.js';
import ImportModule from '../../../src/import/index.js';
import PanelAdapterModule from '../../../src/properties-panel/index.js';

import { bootstrapBpmnModeler, collapsedSubprocessBpmn, simpleBpmn } from '../../helpers/index.js';

import unparsableExtensionBpmn from '../../fixtures/import/unparsable-extension.bpmn?raw';
import syntheticExtension from '../../fixtures/import/synthetic-extension.json';

import {
  applicationFinding,
  bootstrapBpmnHost,
  buttonsNamed,
  elementFinding,
  entryFinding,
  removeHosts,
  settle
} from './support/host.js';

afterEach(removeHosts);

const banners = () => [ ...document.querySelectorAll('.bpd-notice--banner') ];
const toasts = () => [ ...document.querySelectorAll('.bpd-notice--toast') ];

function bootstrap(options = {}) {
  return bootstrapBpmnHost({ modules: [ BpmnlintSourceModule ], ...options });
}

describe('matrix a: this library alone', () => {

  it('starts without a properties panel and without a lint plugin (K4)', async () => {
    const host = await bootstrap();

    expect(host.get('propertiesPanel', false)).toBeFalsy();
    expect(host.get('linting', false)).toBeFalsy();

    // Both modules that serve an optional peer load and stay inert.
    expect(host.get(SERVICES.PANEL_ADAPTER).isActive()).toBe(false);
    expect(host.get(SERVICES.BPMNLINT_SOURCE).getMode()).toBeNull();

    expect(host.diagnostics.getAll()).toEqual([]);
    expect(host.markers()).toEqual([]);
    expect(host.counter().textContent).toContain('No findings');
    expect(banners()).toEqual([]);
    expect(toasts()).toEqual([]);
  });

  it('shows the findings of a producer in every display', async () => {
    const host = await bootstrap();

    host.diagnostics.set('sample', [
      entryFinding('sample:name', 'Task_1', 'name'),
      elementFinding('sample:task', 'Task_1', 'warning'),
      elementFinding('sample:end', 'EndEvent_1', 'info'),
      applicationFinding('sample:server', 'warning')
    ]);

    // Canvas: one marker per element, with a name that counts the findings.
    expect(host.markers()).toHaveLength(2);
    expect(host.markerOf('Task_1').querySelector('button').getAttribute('aria-label')).toBe('1 error, 1 warning');
    expect(host.markerOf('EndEvent_1').querySelector('button').getAttribute('aria-label')).toBe('1 info');

    // Counter: all findings by severity.
    expect(host.counter().textContent).toContain('1 error');
    expect(host.counter().textContent).toContain('2 warnings');
    expect(host.counter().textContent).toContain('1 info');

    // Findings list: one row per finding.
    expect(host.rows()).toHaveLength(4);
    expect(host.findings.querySelector('[role="status"]').textContent).toContain('4 findings');

    // Banner: the application finding.
    expect(banners()).toHaveLength(1);
    expect(host.banner.getFinding().key).toBe('sample:server');
    expect(host.banner.element.getAttribute('role')).toBe('status');

    // Another source replaces nothing.
    host.diagnostics.set('other', [ elementFinding('other:start', 'StartEvent_1') ]);

    expect(host.markers()).toHaveLength(3);
    expect(host.rows()).toHaveLength(5);

    host.diagnostics.clear('sample');

    expect(host.markers()).toHaveLength(1);
    expect(host.rows()).toHaveLength(1);
    expect(banners()).toEqual([]);

    host.diagnostics.clear('other');

    expect(host.markers()).toEqual([]);
    expect(host.counter().textContent).toContain('No findings');
  });

  // Issue #64. A producer reports one key. A closed banner stays closed while
  // the key is reported. The list is then the only place of the action.
  it('keeps the action of an application finding in the list after the banner was closed', async () => {
    const host = await bootstrap();

    const retry = vi.fn();

    host.diagnostics.set('sample', [
      elementFinding('sample:task', 'Task_1'),
      applicationFinding('sample:server', 'warning', { action: { label: 'Retry', onClick: retry } })
    ]);

    // The banner and the row of the same finding.
    expect(buttonsNamed('Retry')).toHaveLength(2);
    expect(host.banner.element.contains(buttonsNamed('Retry')[0])).toBe(true);
    expect(host.row('sample:server').contains(buttonsNamed('Retry')[1])).toBe(true);

    await userEvent.click(host.banner.element.querySelector('.bpd-notice__close'));

    expect(banners()).toEqual([]);
    expect(buttonsNamed('Retry')).toEqual([ host.row('sample:server').querySelector('.bpd-list__action') ]);

    // The producer reports the same failure again. The banner stays closed.
    host.diagnostics.set('sample', [
      elementFinding('sample:task', 'Task_1'),
      applicationFinding('sample:server', 'warning', {
        action: {
          label: 'Retry',
          onClick() {
            retry();
            host.diagnostics.set('sample', [ elementFinding('sample:task', 'Task_1') ]);
          }
        }
      })
    ]);

    expect(banners()).toEqual([]);
    expect(buttonsNamed('Retry')).toHaveLength(1);

    host.get('selection').select(host.get('elementRegistry').get('EndEvent_1'));

    buttonsNamed('Retry')[0].focus();
    await userEvent.keyboard('{Enter}');
    await settle();

    // The finding is gone, nothing was selected and the focus is in the list.
    expect(retry).toHaveBeenCalledTimes(1);
    expect(buttonsNamed('Retry')).toEqual([]);
    expect(host.rows()).toHaveLength(1);
    expect(host.get('selection').get().map((element) => element.id)).toEqual([ 'EndEvent_1' ]);
    expect(document.activeElement).toBe(host.findings.querySelector('.bpd-list'));
  });

  it('hides and shows the markers through the counter', async () => {
    const host = await bootstrap();

    host.diagnostics.set('sample', [ elementFinding('sample:task', 'Task_1') ]);

    const visible = () => getComputedStyle(host.markerOf('Task_1')).display !== 'none'
      && host.get(SERVICES.MARKERS).isVisible();

    expect(visible()).toBe(true);

    host.counter().querySelector('button').click();

    expect(host.get(SERVICES.MARKERS).isVisible()).toBe(false);
    expect(host.markers().filter((marker) => marker.getBoundingClientRect().width > 0)).toEqual([]);

    host.counter().querySelector('button').click();

    expect(visible()).toBe(true);
  });

  it('selects the element of a finding from the list without a properties panel (K4)', async () => {
    const host = await bootstrap();

    // The adapter sends no panel map in a host without a panel. The list
    // still announces the entry through `propertiesPanel.showEntry`. A host
    // with a panel of its own can follow that event.
    const panelEvents = [];

    host.eventBus.on(
      [ 'propertiesPanel.setErrors', 'propertiesPanel.setDiagnostics' ],
      10000,
      (event) => panelEvents.push(event.type)
    );

    host.diagnostics.set('sample', [ entryFinding('sample:name', 'Task_1', 'name') ]);

    host.row('sample:name').querySelector('button').click();

    await settle();

    expect(host.get('selection').get().map((element) => element.id)).toEqual([ 'Task_1' ]);
    expect(panelEvents).toEqual([]);
  });

  it('follows a finding from the list to the plane of a collapsed sub-process', async () => {
    const host = await bootstrap({ xml: collapsedSubprocessBpmn });

    const canvas = host.get('canvas');

    host.diagnostics.set('sample', [
      elementFinding('sample:outer', 'Task_Outer'),
      elementFinding('sample:inner', 'Task_Inner', 'warning')
    ]);

    // The process plane is open. The inner task lies on another plane.
    expect(canvas.getRootElement().id).toBe('Process_Planes');
    expect(host.rows()).toHaveLength(2);

    host.row('sample:inner').querySelector('button').click();

    await settle();

    expect(canvas.getRootElement().id).toBe('SubProcess_1_plane');
    expect(host.get('selection').get().map((element) => element.id)).toEqual([ 'Task_Inner' ]);

    // The marker of the inner task is visible on its plane.
    expect(host.markerOf('Task_Inner').getBoundingClientRect().width).toBeGreaterThan(0);

    host.row('sample:outer').querySelector('button').click();

    await settle();

    expect(canvas.getRootElement().id).toBe('Process_Planes');
    expect(host.get('selection').get().map((element) => element.id)).toEqual([ 'Task_Outer' ]);
    expect(host.markerOf('Task_Outer').getBoundingClientRect().width).toBeGreaterThan(0);
  });

  it('reports import warnings as findings and as one toast (sketch number 9)', async () => {
    const host = await bootstrap({ config: { moddleExtensions: { syn: syntheticExtension } } });

    expect(toasts()).toEqual([]);

    await host.modeler.importXML(unparsableExtensionBpmn);

    const warnings = host.diagnostics.getBySource('import');

    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings.every((finding) => finding.severity === 'warning')).toBe(true);

    expect(toasts()).toHaveLength(1);
    expect(host.toast.element.getAttribute('role')).toBe('status');
    expect(host.toast.element.querySelector('.bpd-notice__text').textContent)
      .toBe(`Import finished with ${warnings.length} warnings`);

    // The toast offers exactly one action.
    expect(host.toast.element.querySelectorAll('.bpd-notice__action')).toHaveLength(1);

    // The list shows the same warnings.
    expect(host.rows()).toHaveLength(warnings.length);

    // The next import replaces the toast and the findings.
    await host.modeler.importXML(simpleBpmn);

    expect(toasts()).toEqual([]);
    expect(host.diagnostics.getBySource('import')).toEqual([]);
    expect(host.rows()).toEqual([]);
  });

  // K9: every subpath is usable on its own.
  describe.each([
    [ './canvas', CanvasModule, [ SERVICES.MARKERS, SERVICES.COUNTER ] ],
    [ './findings-list', FindingsListModule, [ SERVICES.FINDINGS_LIST ] ],
    [ './import', ImportModule, [ SERVICES.IMPORT_SOURCE ] ],
    [ './properties-panel', PanelAdapterModule, [ SERVICES.PANEL_ADAPTER ] ],
    [ './bpmnlint', BpmnlintSourceModule, [ SERVICES.BPMNLINT_SOURCE ] ]
  ])('the module of %s alone', (subpath, module, services) => {

    it('starts in bpmn-js and brings the core service along', async () => {
      const { get } = await bootstrapBpmnModeler({ modules: [ module ], xml: simpleBpmn });

      for (const service of services) {
        expect(get(service, false), service).toBeTruthy();
      }

      const diagnostics = get(SERVICES.CORE);

      diagnostics.set('sample', [ elementFinding('sample:task', 'Task_1') ]);

      expect(diagnostics.getByElement('Task_1')).toHaveLength(1);
    });
  });
});
