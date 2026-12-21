// Sample unit test. It proves that the unit project runs in jsdom.
import { describe, expect, inject, it } from 'vitest';

describe('unit test environment', () => {

  it('runs in jsdom', () => {
    expect(typeof window).toBe('object');
    expect(navigator.userAgent).toMatch(/jsdom/);
  });

  it('has a DOM', () => {
    const button = document.createElement('button');

    button.className = 'bpd-sample';
    button.setAttribute('aria-label', '2 errors, 1 warning');
    document.body.appendChild(button);

    expect(document.querySelector('.bpd-sample')).toBe(button);
    expect(button.getAttribute('aria-label')).toBe('2 errors, 1 warning');

    button.remove();
  });

  it('has no SVG layout, which is why canvas tests run in a browser', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');

    rect.setAttribute('width', '100');
    rect.setAttribute('height', '80');
    svg.appendChild(rect);
    document.body.appendChild(svg);

    // The stubs of test/helpers/jsdom-svg.js answer with empty geometry.
    expect(rect.getBBox()).toEqual({ x: 0, y: 0, width: 0, height: 0 });
    expect(rect.getBoundingClientRect().width).toBe(0);

    svg.remove();
  });

  it('stubs the SVG matrix arithmetic that diagram-js needs', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

    const matrix = svg.createSVGMatrix().scale(2).translate(10, 20);

    expect(matrix).toMatchObject({ a: 2, d: 2, e: 20, f: 40 });
    expect(matrix.multiply(matrix.inverse())).toMatchObject({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
    expect(matrix).toBeInstanceOf(window.SVGMatrix);

    expect(svg.transform.baseVal.consolidate()).toBeNull();

    svg.transform.baseVal.appendItem(svg.createSVGTransformFromMatrix(matrix));

    expect(svg.transform.baseVal.consolidate().matrix).toMatchObject({ a: 2, e: 20 });
  });

  it('knows the installed peer versions', () => {
    const peers = inject('peers');

    expect(peers['diagram-js']).toMatch(/^\d+\.\d+\.\d+/);
    expect(peers['bpmn-js']).toMatch(/^\d+\.\d+\.\d+/);
  });
});
