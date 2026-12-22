/**
 * The map builder of the panel adapter. It decides what each entry of the
 * panel shows for one element.
 *
 * Several findings on one entry collapse to the most severe one. The option
 * `precedence` decides between a foreign panel message and an own finding. A
 * mirrored hint is the weakest candidate.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { isInterceptedFinding, toDiagnostic } from './diagnostics.js';
import { applyPrecedence, joinDiagnostics } from './precedence.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/safe-translate.js').Translate} Translate
 * @typedef {import('./diagnostics.js').DiagnosticsMap} DiagnosticsMap
 * @typedef {import('./diagnostics.js').ErrorsMap} ErrorsMap
 * @typedef {import('./precedence.js').PanelPrecedence} PanelPrecedence
 *
 * @typedef {Object} PanelMaps   what the panel shows for one element
 * @property {DiagnosticsMap} diagnostics   the payload of `setDiagnostics`
 * @property {ErrorsMap} errors   the payload of `setErrors`
 * @property {Record<string, Finding[]>} parts   the findings behind each diagnostic
 * @property {Record<string, Finding[]>} errorParts   the findings behind each error text
 *
 * @typedef {Object} PanelMapsInput
 * @property {Object | null} [element]   the element that the panel shows
 * @property {Iterable<Finding>} findings   the findings of the element, in the
 *   order of the core service. A foreign panel message is one of them.
 * @property {Iterable<Finding>} [foreign]   foreign messages that are not
 *   stored. Each one names its entry. They come first.
 * @property {(finding: Finding) => string[]} resolveEntryIds   the entries of a finding
 * @property {() => Map<string, Finding>} [collectHints]   yields the mirrored
 *   hint of each entry. It runs after the entries of every finding are resolved.
 * @property {PanelPrecedence} precedence
 * @property {(finding: Finding) => string} describe   the message of an own finding
 * @property {Translate} translate   joins several messages of one entry
 */

/**
 * Build the maps of one element.
 *
 * The legacy event `propertiesPanel.setErrors` carries errors only. Its map
 * is therefore decided among the errors of an entry. An entry whose winner
 * is a foreign warning still shows an own error on a panel that renders
 * errors only.
 *
 * @param {PanelMapsInput} input
 *
 * @return {PanelMaps}
 */
export function buildPanelMaps(input) {
  const { element = null, findings, foreign = [], collectHints = () => new Map(), precedence } = input;

  const diagnostics = {};
  const errors = {};
  const parts = {};
  const errorParts = {};

  /** @type {Map<string, { foreign: Finding[], own: Finding[] }>} */
  const byEntry = new Map();

  const candidatesOf = (entryId) => {
    if (!byEntry.has(entryId)) {
      byEntry.set(entryId, { foreign: [], own: [] });
    }

    return byEntry.get(entryId);
  };

  for (const finding of foreign) {
    candidatesOf(finding.scope.entryId).foreign.push(finding);
  }

  for (const finding of findings) {
    const side = isInterceptedFinding(finding) ? 'foreign' : 'own';

    for (const entryId of input.resolveEntryIds(finding)) {
      candidatesOf(entryId)[side].push(finding);
    }
  }

  const hints = collectHints();

  for (const entryId of hints.keys()) {
    candidatesOf(entryId);
  }

  const options = { describe: input.describe };

  const merge = (winners) => joinDiagnostics(
    winners.map((finding) => toDiagnostic(finding, options)),
    { translate: input.translate }
  );

  for (const [ entryId, candidates ] of byEntry) {
    const context = { entryId, element };

    const winners = applyPrecedence(precedence, { ...context, ...candidates });

    // The hint is the weakest candidate. A finding of the entry itself
    // covers it, also one with the severity `info`.
    if (!winners.length && hints.has(entryId)) {
      winners.push(hints.get(entryId));
    }

    if (winners.length) {
      parts[entryId] = winners;
      diagnostics[entryId] = merge(winners);
    }

    const errorWinners = applyPrecedence(precedence, {
      ...context,
      foreign: candidates.foreign.filter(isLegacyError),
      own: candidates.own.filter(isLegacyError)
    });

    if (errorWinners.length) {
      errorParts[entryId] = errorWinners;
      errors[entryId] = merge(errorWinners).message;
    }
  }

  return { diagnostics, errors, parts, errorParts };
}

// What `propertiesPanel.setErrors` can carry: an error with a text.
function isLegacyError(finding) {
  const diagnostic = isInterceptedFinding(finding) ? finding.diagnostic : finding;

  return diagnostic.severity === 'error' && Boolean(diagnostic.message);
}
