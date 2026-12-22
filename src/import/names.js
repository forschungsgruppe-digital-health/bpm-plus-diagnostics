/**
 * The names of the import source.
 *
 * They follow ADR-0004. The service name, the source name and the event name
 * come from `src/core/names.js`. This file imports no bpmn.io package.
 */
import { IMPORT_SUMMARY_EVENT, SERVICES, SOURCES } from '../core/names.js';

/**
 * The name of the import source service in bpmn-js.
 */
export const IMPORT_SOURCE_SERVICE = SERVICES.IMPORT_SOURCE;

/**
 * The source name of the findings.
 */
export const IMPORT_SOURCE = SOURCES.IMPORT;

/**
 * Fires once per import, after the findings were replaced.
 * The payload is `{ summary }`. The name is defined in `src/core/names.js`.
 */
export { IMPORT_SUMMARY_EVENT };

/**
 * The key of the import summary. It is the same for every import, so a new
 * summary replaces the one before.
 */
export const IMPORT_SUMMARY_KEY = 'import:summary';

/**
 * The key of the finding for a failed import.
 */
export const IMPORT_ERROR_KEY = 'import:error';
