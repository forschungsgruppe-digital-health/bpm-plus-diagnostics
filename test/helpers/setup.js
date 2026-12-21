// Vitest setup file for the unit and the browser project.
import { afterEach } from 'vitest';

import { destroyAll } from './bootstrap.js';
import { installSvgStubs } from './jsdom-svg.js';

// No-op in a real browser.
installSvgStubs();

// Editors of a test never leak into the next one.
afterEach(() => {
  destroyAll();
});
