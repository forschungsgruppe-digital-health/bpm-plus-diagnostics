/**
 * Optional default renderers for the system status banner and the import
 * toast. Plain DOM.
 *
 * Importing this module registers nothing and touches no document. The host
 * calls `createBanner()` and `createImportToast()` and owns what they return.
 * The stylesheet is `./host/host.css`. The host imports it itself.
 *
 * This module must stay importable without any optional peer installed.
 */
export { createBanner } from './banner.js';

export { createImportToast } from './toast.js';

export { HOST_TEXTS } from './translate.js';
