/**
 * Mirror rules of the panel adapter (issue #15, sketch number 7).
 *
 * A finding with the scope `application` has no entry. A mirror rule names the
 * entries at which such a finding also appears as a hint. An unreachable
 * server then shows at the field that needs the server. A rule can bring a text
 * of its own for the hint (issue #65). It names the effect at the field.
 *
 * Pure functions. This file imports no bpmn.io package.
 */
import { pickMostSevere } from './diagnostics.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 *
 * @typedef {string | string[] | ((finding: Finding, element: Object | undefined) => string | string[] | null | undefined)} MirrorEntryIds
 *
 * @typedef {Object} MirrorRule
 * @property {string | string[]} [source]   the sources that the rule covers. The default is every source.
 * @property {string | RegExp} [key]   the key of the finding. A text must equal the key. A pattern must match it.
 * @property {MirrorEntryIds} entryIds   the entries that show the hint
 * @property {string} [message]   the text of the hint, translated by the host. The default is the message of the finding.
 *
 * @typedef {Object} NormalizedMirrorRule
 * @property {string[] | null} sources
 * @property {string | RegExp | null} key
 * @property {MirrorEntryIds} entryIds
 * @property {string} [message]   missing if the rule has no text of its own
 */

/**
 * The severity of every mirrored hint. The banner carries the real severity.
 */
export const MIRROR_SEVERITY = 'info';

/**
 * Check the option `mirror` and bring it into one shape.
 *
 * @param {MirrorRule | MirrorRule[] | null | undefined} mirror
 * @param {string} [path]   the name of the option in error messages
 *
 * @return {NormalizedMirrorRule[]}
 *
 * @throws {TypeError} if a rule is invalid
 */
export function normalizeMirrorRules(mirror, path = 'mirror') {
  if (mirror === undefined || mirror === null) {
    return [];
  }

  const rules = Array.isArray(mirror) ? mirror : [ mirror ];

  return rules.map((rule, index) => {
    const at = `"${path}[${index}]"`;

    if (typeof rule !== 'object' || rule === null) {
      throw new TypeError(`${at} must be an object.`);
    }

    const { source, key, entryIds, message } = rule;

    if (source === undefined && key === undefined) {
      throw new TypeError(`${at} needs "source" or "key".`);
    }

    const sources = source === undefined ? null : (Array.isArray(source) ? [ ...source ] : [ source ]);

    if (sources && (!sources.length || !sources.every(isText))) {
      throw new TypeError(`${at}.source must be a source name or a list of source names.`);
    }

    if (key !== undefined && !isText(key) && !isPattern(key)) {
      throw new TypeError(`${at}.key must be a key or a regular expression.`);
    }

    const validEntryIds = typeof entryIds === 'function'
      || isText(entryIds)
      || (Array.isArray(entryIds) && entryIds.length > 0 && entryIds.every(isText));

    if (!validEntryIds) {
      throw new TypeError(`${at}.entryIds must be an entry id, a list of entry ids or a function.`);
    }

    if (message !== undefined && !isText(message)) {
      throw new TypeError(`${at}.message must be a non-empty string.`);
    }

    return {
      sources,

      // A copy without the flags `g` and `y`. Such a pattern keeps a position
      // between two tests.
      key: isPattern(key)
        ? new RegExp(key.source, key.flags.replace(/[gy]/g, ''))
        : (key === undefined ? null : key),
      entryIds: Array.isArray(entryIds) ? [ ...entryIds ] : entryIds,
      ...(message === undefined ? {} : { message })
    };
  });
}

/**
 * The entries at which a finding is mirrored. Only a finding with the scope
 * `application` is mirrored. Every matching rule adds its entries.
 *
 * @param {NormalizedMirrorRule[]} rules   the result of {@link normalizeMirrorRules}
 * @param {Finding} finding
 * @param {Object} [element]   the diagram element that the panel shows
 *
 * @return {string[]} the entry ids, without duplicates
 */
export function resolveMirrorEntryIds(rules, finding, element) {
  return [ ...matchMirrorRules(rules, finding, element).keys() ];
}

/**
 * The entries at which a finding is mirrored, each with the text that a rule
 * brings for it. If several rules name the same entry, the first one that has
 * a text provides it. A rule without a text does not hide the text of another.
 *
 * @param {NormalizedMirrorRule[]} rules
 * @param {Finding} finding
 * @param {Object} [element]
 *
 * @return {Map<string, string | undefined>} the text per entry id. `undefined` stands for the message of the finding.
 */
function matchMirrorRules(rules, finding, element) {

  /** @type {Map<string, string | undefined>} */
  const messages = new Map();

  if (!finding || !finding.scope || finding.scope.type !== 'application') {
    return messages;
  }

  for (const rule of rules || []) {
    if (rule.sources && !rule.sources.includes(finding.source)) {
      continue;
    }

    if (typeof rule.key === 'string' && rule.key !== finding.key) {
      continue;
    }

    if (rule.key instanceof RegExp && !rule.key.test(String(finding.key))) {
      continue;
    }

    const resolved = typeof rule.entryIds === 'function'
      ? rule.entryIds(finding, element)
      : rule.entryIds;

    for (const entryId of Array.isArray(resolved) ? resolved : [ resolved ]) {
      if (isText(entryId)) {
        messages.set(entryId, messages.get(entryId) || rule.message);
      }
    }
  }

  return messages;
}

/**
 * Compute the hint of every mirror entry. An entry shows one hint. The most
 * severe application finding wins. Among equals the first one wins. The hint
 * has the text that a rule brings for this finding, or else its message.
 *
 * @param {NormalizedMirrorRule[]} rules
 * @param {Iterable<Finding>} findings   all findings. Only those with the scope `application` count.
 * @param {Object} [element]
 *
 * @return {Map<string, Finding>} the hint per entry id
 */
export function collectMirroredHints(rules, findings, element) {

  /** @type {Map<string, Array<{ severity: Finding['severity'], finding: Finding, message: string | undefined }>>} */
  const byEntry = new Map();

  if (rules && rules.length) {
    for (const finding of findings) {
      for (const [ entryId, message ] of matchMirrorRules(rules, finding, element)) {
        if (!byEntry.has(entryId)) {
          byEntry.set(entryId, []);
        }

        byEntry.get(entryId).push({ severity: finding.severity, finding, message });
      }
    }
  }

  const hints = new Map();

  for (const [ entryId, candidates ] of byEntry) {
    const { finding, message } = pickMostSevere(candidates);

    hints.set(entryId, toMirroredHint(finding, message));
  }

  return hints;
}

/**
 * The hint that an entry shows for an application finding. It is a copy with
 * the severity `info` and without the action. The action stays at the banner,
 * so one cause offers one action. The copy never enters the core service. So a
 * text of its own changes the entry only.
 *
 * @param {Finding} finding
 * @param {string} [message]   the text of the hint. The default is the message of the finding.
 *
 * @return {Finding}
 */
export function toMirroredHint(finding, message = finding.message) {
  const hint = { ...finding, severity: MIRROR_SEVERITY, message, mirrored: true };

  delete hint.action;

  return hint;
}

// A pattern from another realm, such as an iframe, fails `instanceof RegExp`.
function isPattern(value) {
  return Object.prototype.toString.call(value) === '[object RegExp]';
}

function isText(value) {
  return typeof value === 'string' && value !== '';
}
