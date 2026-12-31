// Runs the page of the section "From an empty page to the first finding" of
// docs/integration-guide.md: index.html, style.css and main.js.
//
// The order of the two imports counts. `support/page.js` creates the elements
// of index.html. main.js then starts the host in them, as the page does.
import { describe, expect, it } from 'vitest';

import { scripts } from './support/page.js';

import '../../../examples/integration/main.js';

const slot = (id) => document.getElementById(id);

describe('docs samples: from an empty page to the first finding (browser)', () => {

  it('index.html loads main.js as a module', () => {
    expect(scripts).toEqual([ { type: 'module', src: './main.js' } ]);
  });

  it('shows one marker and one row in the findings list', () => {
    expect(slot('canvas').querySelectorAll('.bpd-marker')).toHaveLength(1);

    const rows = slot('findings').querySelectorAll('tbody tr');

    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('The start event has no name.');
  });

  it('gives the canvas the room that the list leaves, and puts the panel next to it', () => {
    const canvas = slot('canvas').getBoundingClientRect();
    const panel = slot('panel').getBoundingClientRect();
    const findings = slot('findings').getBoundingClientRect();

    expect(canvas.height).toBeGreaterThan(300);
    expect(panel.width).toBe(300);
    expect(panel.left).toBeGreaterThanOrEqual(canvas.right);
    expect(findings.top).toBeGreaterThanOrEqual(canvas.bottom);
    expect(Math.round(findings.bottom)).toBe(window.innerHeight);
  });

  it('loads the stylesheets of bpmn-js and of the properties panel', () => {

    // diagram-js.css positions the palette. Without it the palette is in the flow.
    expect(getComputedStyle(slot('canvas').querySelector('.djs-palette')).position).toBe('absolute');

    // bpmn-embedded.css brings the icons of the palette.
    expect(getComputedStyle(slot('canvas').querySelector('.djs-palette .entry'), '::before').fontFamily)
      .toContain('bpmn');

    // properties-panel.css lays the panel out.
    expect(getComputedStyle(slot('panel').querySelector('.bio-properties-panel')).display).toBe('flex');
  });
});
