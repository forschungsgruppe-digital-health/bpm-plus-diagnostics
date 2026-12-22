/**
 * Source for import warnings of bpmn-js and dmn-js.
 *
 * The default export is a diagram-js module for bpmn-js. It registers the
 * service `bpmPlusDiagnosticsImportSource`. `bindDmnImport` binds the source
 * to the manager of dmn-js.
 *
 * This module must stay importable without any optional peer installed.
 */
export { default } from './module.js';

export { default as ImportSource } from './ImportSource.js';

export { bindDmnImport } from './dmn.js';

export {
  createImportFindings,
  createImportSummary,
  resolveElementId
} from './findings.js';

export { IMPORT_TEXTS } from './texts.js';

export {
  IMPORT_ERROR_KEY,
  IMPORT_SOURCE,
  IMPORT_SOURCE_SERVICE,
  IMPORT_SUMMARY_EVENT,
  IMPORT_SUMMARY_KEY
} from './names.js';
