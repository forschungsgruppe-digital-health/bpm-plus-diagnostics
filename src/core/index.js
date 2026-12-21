/**
 * Core entry. Finding contract, helpers and the core diagram-js module.
 *
 * The contract and the helpers are in place. The core module follows in
 * issue #6.
 * This module must stay importable without any optional peer installed.
 */
export {
  InvalidFindingError,
  SCOPE_TYPES,
  isScopeType,
  normalizeFinding
} from './contract.js';

export {
  SEVERITIES,
  compareSeverity,
  countBySeverity,
  isSeverity,
  maxSeverity,
  severityFromLintCategory
} from './severity.js';

export {
  dedupeFindings,
  preferFinding
} from './dedupe.js';
