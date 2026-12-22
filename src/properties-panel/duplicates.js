/**
 * One foreign message at several entries (issue #84).
 *
 * The panel map has no key for a group. A group shows its dot if one of its own
 * entries has a message. A sender with a field deeper inside therefore reports
 * the same text twice, once for the field and once for the entry around it.
 *
 * It is one problem, so the core service holds one finding. The finding keeps
 * the message of every entry in `panelEntries`. The panel gets all of them back.
 *
 * Pure functions. This file imports no bpmn.io package.
 */

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 */

/**
 * Merge the messages of one foreign map that say the same.
 *
 * Two messages say the same if the event, the element, the severity and the
 * text are equal. The merged finding does not depend on the order of the
 * entries. If only one of the messages has an action, it provides the finding.
 *
 * A message keeps its key as long as one of its entries still carries it. Its
 * row in the findings list then keeps the focus. The key moves on only if its
 * entry has another message now that has no other key to take.
 *
 * @param {Finding[]} messages   one finding per entry, in the order of the sender
 * @param {Finding[]} [previous]   the findings that the result replaces
 *
 * @return {Finding[]}
 */
export function mergeDuplicates(messages, previous = []) {

  /** @type {Map<string, Finding[]>} */
  const byContent = new Map();

  for (const message of messages) {
    const content = contentOf(message);

    byContent.set(content, [ ...(byContent.get(content) || []), message ]);
  }

  for (const parts of byContent.values()) {
    parts.sort(compareEntries);
  }

  const keyOf = createKeys(byContent, previous);

  return [ ...byContent ].map(([ content, parts ]) => ({
    ...(parts.find((part) => part.action) || parts[0]),
    key: keyOf(content),
    ...(parts.length > 1 ? { panelEntries: parts } : {})
  }));
}

/**
 * Choose the key of each merged message. No key occurs twice.
 *
 * @param {Map<string, Finding[]>} byContent   the messages that say the same, in the order of their entries
 * @param {Finding[]} previous
 *
 * @return {(content: string) => string}
 */
function createKeys(byContent, previous) {

  // The keys that a message had before.
  const known = new Map();

  for (const [ content, parts ] of byContent) {
    const entryIds = parts.map(entryIdOf);

    const finding = previous.find((other) => {
      return contentOf(other) === content
        && partsOf(other).some((part) => entryIds.includes(entryIdOf(part)));
    });

    if (finding) {
      known.set(content, finding.key);
    }
  }

  const contentByKey = new Map([ ...byContent ].flatMap(([ content, parts ]) => {
    return parts.map((part) => [ part.key, content ]);
  }));

  const knownKeys = new Set(known.values());

  // The first key of the entries of a message that no other message had.
  const freeKeyOf = (content) => byContent.get(content)
    .map((part) => part.key)
    .find((key) => !knownKeys.has(key) || known.get(content) === key);

  return (content) => {
    const key = known.get(content);
    const holder = contentByKey.get(key);

    if (key && (!holder || freeKeyOf(holder))) {
      return key;
    }

    return freeKeyOf(content) || byContent.get(content)[0].key;
  };
}

/**
 * The messages behind the findings of one panel, one per entry. This is what
 * the panel shows. It reverts {@link mergeDuplicates}.
 *
 * Two messages of one entry come in the order of their sender. The panel shows
 * the first one of the same severity.
 *
 * @param {Finding[]} findings   foreign panel messages, the ones of one event next to each other
 *
 * @return {Finding[]}
 */
export function splitDuplicates(findings) {
  const parts = findings.flatMap(partsOf);
  const events = [ ...new Set(parts.map((part) => part.panelEvent)) ];

  return parts.sort((a, b) => events.indexOf(a.panelEvent) - events.indexOf(b.panelEvent) || indexOf(a) - indexOf(b));
}

/**
 * Order the entries of one message for the navigation. The entry that the user
 * should get to comes first. The document of the panel decides.
 *
 * 1. An entry that the panel does not render, or that is hidden itself, is no
 *    target. A closed group is no obstacle. The panel renders its entries, and
 *    `propertiesPanel.showEntry` opens it.
 * 2. An entry that contains another one of the list is no target. The inner one
 *    is the field.
 * 3. Of the others the first one wins that is on the screen, else the first one.
 *
 * If no target is left, the order stays as it is.
 *
 * The panel marks an entry with `data-entry-id` and looks entries up by it.
 *
 * @param {string[]} entryIds
 * @param {Document | null | undefined} document   the document that shows the panel
 *
 * @return {string[]}
 */
export function orderByTarget(entryIds, document) {
  if (!document) {
    return entryIds;
  }

  // In the order of the document. A page can hold several panels.
  const entries = [ ...document.querySelectorAll('[data-entry-id]') ]
    .map((node) => ({ node, entryId: node.getAttribute('data-entry-id') }))
    .filter(({ node, entryId }) => entryIds.includes(entryId) && !isHidden(node));

  const outer = new Set(
    entries
      .filter(({ node, entryId }) => entries.some((other) => other.entryId !== entryId && node.contains(other.node)))
      .map(({ entryId }) => entryId)
  );

  const targets = entries.filter(({ entryId }) => !outer.has(entryId));

  const target = targets.find(({ node }) => node.getClientRects().length > 0) || targets[0];

  return target ? [ ...new Set([ target.entryId, ...entryIds ]) ] : entryIds;
}

function partsOf(finding) {
  return finding.panelEntries || [ finding ];
}

function contentOf({ panelEvent, scope, severity, message }) {
  return JSON.stringify([ panelEvent, scope.elementId, severity, message ]);
}

function entryIdOf(finding) {
  return finding.scope.entryId;
}

function indexOf(finding) {
  return finding.panelIndex || 0;
}

// Code unit order. It does not depend on the locale of the runtime.
function compareEntries(a, b) {
  const [ idA, idB ] = [ entryIdOf(a), entryIdOf(b) ];

  return idA === idB ? indexOf(a) - indexOf(b) : idA < idB ? -1 : 1;
}

// The panel hides a closed group with an element around its entries, never with
// the entry itself. An entry without a layout of its own is hidden by its sender.
function isHidden(node) {
  const view = node.ownerDocument.defaultView;

  return Boolean(view) && view.getComputedStyle(node).display === 'none';
}
