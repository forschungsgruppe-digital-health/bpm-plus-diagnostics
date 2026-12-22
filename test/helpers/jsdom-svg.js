// SVG geometry stubs for jsdom.
//
// jsdom has no layout engine. diagram-js calls a few SVG geometry methods
// while it imports a diagram. These stubs provide matrix arithmetic and empty
// bounding boxes, so the editors can be bootstrapped in unit tests.
//
// The stubs are only installed in the jsdom test environment. They are never
// part of the library. Tests that need real geometry belong in test/browser.

class StubMatrix {
  constructor(a = 1, b = 0, c = 0, d = 1, e = 0, f = 0) {
    Object.assign(this, { a, b, c, d, e, f });
  }

  multiply(m) {
    return new StubMatrix(
      this.a * m.a + this.c * m.b,
      this.b * m.a + this.d * m.b,
      this.a * m.c + this.c * m.d,
      this.b * m.c + this.d * m.d,
      this.a * m.e + this.c * m.f + this.e,
      this.b * m.e + this.d * m.f + this.f
    );
  }

  translate(x = 0, y = 0) {
    return this.multiply(new StubMatrix(1, 0, 0, 1, x, y));
  }

  scale(factor = 1) {
    return this.multiply(new StubMatrix(factor, 0, 0, factor, 0, 0));
  }

  scaleNonUniform(x = 1, y = 1) {
    return this.multiply(new StubMatrix(x, 0, 0, y, 0, 0));
  }

  inverse() {
    const { a, b, c, d, e, f } = this;
    const determinant = a * d - b * c;

    return new StubMatrix(
      d / determinant,
      -b / determinant,
      -c / determinant,
      a / determinant,
      (c * f - d * e) / determinant,
      (b * e - a * f) / determinant
    );
  }
}

class StubPoint {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  matrixTransform(m) {
    return new StubPoint(m.a * this.x + m.c * this.y + m.e, m.b * this.x + m.d * this.y + m.f);
  }
}

class StubTransform {
  constructor(matrix = new StubMatrix()) {
    this.matrix = matrix;
  }

  setMatrix(matrix) {
    this.matrix = matrix;
  }

  setTranslate(x, y) {
    this.matrix = new StubMatrix().translate(x, y);
  }

  setScale(x, y) {
    this.matrix = new StubMatrix().scaleNonUniform(x, y);
  }
}

class StubTransformList {
  constructor() {
    this.items = [];
  }

  get numberOfItems() {
    return this.items.length;
  }

  clear() {
    this.items = [];
  }

  getItem(index) {
    return this.items[index];
  }

  appendItem(item) {
    this.items.push(item);

    return item;
  }

  createSVGTransformFromMatrix(matrix) {
    return new StubTransform(matrix);
  }

  consolidate() {
    if (!this.items.length) {
      return null;
    }

    const matrix = this.items.reduce((result, item) => result.multiply(item.matrix), new StubMatrix());

    this.items = [ new StubTransform(matrix) ];

    return this.items[0];
  }
}

function stub(prototype, name, implementation) {
  if (prototype && typeof prototype[name] !== 'function') {
    Object.defineProperty(prototype, name, {
      configurable: true,
      writable: true,
      value: implementation
    });
  }
}

/**
 * Install the stubs if the environment is jsdom. A real browser is left alone.
 *
 * @param {Window} [target]
 * @return {boolean} true if the environment is jsdom
 */
export function installSvgStubs(target = globalThis.window) {
  if (!target || !/jsdom/i.test(target.navigator.userAgent)) {
    return false;
  }

  const element = target.SVGElement.prototype;
  const svg = target.SVGSVGElement.prototype;

  // tiny-svg checks `transform instanceof SVGMatrix`.
  if (typeof target.SVGMatrix !== 'function') {
    target.SVGMatrix = StubMatrix;
  }

  stub(element, 'getBBox', () => ({ x: 0, y: 0, width: 0, height: 0 }));
  stub(element, 'getCTM', () => new StubMatrix());
  stub(element, 'getScreenCTM', () => new StubMatrix());

  stub(svg, 'createSVGMatrix', () => new StubMatrix());
  stub(svg, 'createSVGPoint', () => new StubPoint());
  stub(svg, 'createSVGTransform', () => new StubTransform());
  stub(svg, 'createSVGTransformFromMatrix', (matrix) => new StubTransform(matrix));

  // diagram-js measures label text with a 2D canvas context. jsdom has the
  // method but only logs "not implemented". Replace it with a rough estimate.
  Object.defineProperty(target.HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    writable: true,
    value: () => ({
      font: '',
      measureText: (text) => ({ width: String(text).length * 6 })
    })
  });

  if (!('transform' in element)) {
    const lists = new WeakMap();

    Object.defineProperty(element, 'transform', {
      configurable: true,
      get() {
        if (!lists.has(this)) {
          lists.set(this, new StubTransformList());
        }

        return { baseVal: lists.get(this) };
      }
    });
  }

  return true;
}
