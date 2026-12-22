// Sample browser test. It bootstraps bpmn-js in a headless browser and checks
// what jsdom cannot provide: real SVG layout.
import { describe, expect, inject, it } from 'vitest';

import bpmnJsPackage from 'bpmn-js/package.json';
import diagramJsPackage from 'diagram-js/package.json';
import dmnJsPackage from 'dmn-js/package.json';

import { bootstrapBpmnModeler, importWarningBpmn, simpleBpmn } from '../helpers/index.js';

describe('bpmn-js in a real browser', () => {

  it('does not run in jsdom', () => {
    expect(navigator.userAgent).not.toMatch(/jsdom/);
    expect(navigator.userAgent).toMatch(/Chrome/);
  });

  it('serves the peer versions that node_modules holds', () => {
    const peers = inject('peers');

    expect(bpmnJsPackage.version).toBe(peers['bpmn-js']);
    expect(diagramJsPackage.version).toBe(peers['diagram-js']);
    expect(dmnJsPackage.version).toBe(peers['dmn-js']);
  });

  it('renders the diagram with real geometry', async () => {
    const { get, container, warnings } = await bootstrapBpmnModeler({ xml: simpleBpmn });

    expect(warnings).toEqual([]);

    const task = get('elementRegistry').get('Task_1');
    const gfx = get('elementRegistry').getGraphics(task);

    const bbox = gfx.getBBox();

    expect(bbox.width).toBeGreaterThanOrEqual(100);
    expect(bbox.height).toBeGreaterThanOrEqual(80);

    const rect = gfx.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();

    expect(rect.width).toBeGreaterThan(0);
    expect(rect.left).toBeGreaterThanOrEqual(containerRect.left);
    expect(rect.right).toBeLessThanOrEqual(containerRect.right);
  });

  it('positions overlays relative to the element', async () => {
    const { get, container } = await bootstrapBpmnModeler({ xml: simpleBpmn });

    const html = document.createElement('button');
    html.className = 'bpd-test-overlay';
    html.textContent = '!';

    get('overlays').add('Task_1', 'bpd-test', { position: { top: -8, right: 8 }, html });

    const task = get('elementRegistry').get('Task_1');
    const viewbox = get('canvas').viewbox();
    const origin = container.getBoundingClientRect();
    const overlay = html.getBoundingClientRect();

    // The overlay sits 8px left of the right edge and 8px above the top edge.
    const expectedLeft = origin.left + (task.x + task.width - 8 - viewbox.x) * viewbox.scale;
    const expectedTop = origin.top + (task.y - 8 - viewbox.y) * viewbox.scale;

    expect(document.body.contains(html)).toBe(true);
    expect(overlay.width).toBeGreaterThan(0);
    expect(Math.abs(overlay.left - expectedLeft)).toBeLessThanOrEqual(1);
    expect(Math.abs(overlay.top - expectedTop)).toBeLessThanOrEqual(1);
  });

  it('zooms the viewbox', async () => {
    const { get } = await bootstrapBpmnModeler({ xml: simpleBpmn });

    const canvas = get('canvas');
    const gfx = get('elementRegistry').getGraphics('Task_1');

    canvas.zoom(1);
    const before = gfx.getBoundingClientRect().width;

    canvas.zoom(2);
    const after = gfx.getBoundingClientRect().width;

    expect(after / before).toBeCloseTo(2, 1);
  });

  it('loads additional modules and reports import warnings', async () => {
    const events = [];

    function Probe(eventBus) {
      eventBus.on('import.done', (event) => events.push(event));
    }

    Probe.$inject = [ 'eventBus' ];

    const { warnings } = await bootstrapBpmnModeler({
      modules: [ { __init__: [ 'bpdProbe' ], bpdProbe: [ 'type', Probe ] } ],
      xml: importWarningBpmn
    });

    expect(warnings.length).toBeGreaterThan(0);
    expect(events).toHaveLength(1);
    expect(events[0].warnings).toHaveLength(warnings.length);
  });
});
