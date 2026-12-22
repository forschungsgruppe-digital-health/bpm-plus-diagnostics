/**
 * DMN entry. The coordinator for dmn-js.
 *
 * dmn-js is a manager with one editor per view. This export has no default
 * module, because nothing here lives inside one view.
 *
 * - `withDmnDiagnostics` prepares the options of dmn-js. All views share one
 *   findings store then.
 * - `createDmnDiagnostics` binds the import source and the dmnlint source to
 *   the manager and navigates from a finding to its view.
 *
 * This is the one building block that composes sources and a display. A host
 * that wants the lint source alone imports `./dmnlint` instead.
 *
 * This module must stay importable without any optional peer installed.
 */
export {
  DmnDiagnostics,
  createDmnDiagnostics,
  withDmnDiagnostics
} from './DmnDiagnostics.js';

export { findNavigationTarget, sameView } from './navigation.js';

// Defined in `./dmnlint`. A host that configures the views needs them here too.
export { DMN_VIEW_TYPES, DRD_VIEW_TYPE } from '../dmnlint/names.js';
