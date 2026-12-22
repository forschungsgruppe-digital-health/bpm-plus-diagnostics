// Vitest setup file for the unit and the browser project.
import { afterAll, afterEach } from 'vitest';

import { destroyAll, settleFeelFields } from './bootstrap.js';
import { installSvgStubs } from './jsdom-svg.js';

// No-op in a real browser.
installSvgStubs();

// Editors of a test never leak into the next one.
afterEach(() => {
  destroyAll();
});

// Nothing of an editor runs after the environment of a test file is gone.
afterAll(() => settleFeelFields());
