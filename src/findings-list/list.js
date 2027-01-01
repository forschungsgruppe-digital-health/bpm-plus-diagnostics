/**
 * The findings list as a plain DOM component.
 *
 * It follows the table pattern of the WAI-ARIA Authoring Practices. The list
 * is a native `<table>` with the columns message, element and source. Each
 * row that can be activated holds a native `<button>` in its first cell.
 * Enter and Space activate it. A `role="status"` region announces the count.
 *
 * The row of a finding with the scope `application` shows `finding.action` as
 * a second native `<button>`. It sits in the last cell, next to the button of
 * the row and never inside of it.
 *
 * With the option `collapsible` the title is a native `<button>` that hides
 * everything but the header. It follows the disclosure pattern.
 *
 * The component needs no editor. The diagram-js service in
 * `BpmPlusDiagnosticsFindingsList.js` connects it to an editor.
 *
 * This file imports no bpmn.io package.
 */
import { SEVERITIES } from '../core/severity.js';
import { isAction } from '../shared/action.js';

import { resolveCollapseOptions } from './collapse.js';
import { createSeverityIcon, createToggleIcon } from './icons.js';
import { applyFilter, describeScope, normalizeFilter } from './model.js';

import {
  TEXTS,
  describeSeverityCount,
  describeSeverityCounts,
  describeStatus,
  safeTranslate,
  severityName
} from './texts.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('./model.js').FindingsFilter} FindingsFilter
 *
 * @typedef {Object} FindingsListOptions
 * @property {{
 *   getAll: () => ReadonlyArray<Readonly<Finding>>,
 *   subscribe?: (listener: () => void) => () => void,
 *   getStore?: () => { subscribe: (listener: () => void) => () => void }
 * }} [diagnostics]   the service `bpmPlusDiagnostics` or a findings store. The
 *   list follows its changes through `subscribe` or `getStore().subscribe`. An
 *   object without them is a snapshot. The list reads it again on `update()`.
 * @property {Iterable<Finding>} [findings]   a fixed list, used without `diagnostics`
 * @property {HTMLElement} [container]   the list is appended to it
 * @property {Document} [document]   the default is the document of the container
 * @property {Function} [translate]   the `translate` service of diagram-js
 * @property {Partial<FindingsFilter>} [filter]   the initial filter
 * @property {(finding: Finding, event: Event) => void} [onActivate]   called when the user activates a row.
 *   It is not called for the action of a finding.
 * @property {(finding: Finding) => boolean} [canActivate]   tells whether a row can be activated.
 *   The default is every row, if `onActivate` is set.
 * @property {(elementId: string, finding: Finding) => string | null | undefined} [describeElement]
 *   the label of an element. The default is its id.
 * @property {(source: string) => string | null | undefined} [describeSource]
 *   the label of a source. The default is its name.
 * @property {(checkedAt: number) => string} [formatTime]   formats `finding.checkedAt`
 * @property {boolean} [collapsible]   the user can collapse the list to its header. Default `false`.
 * @property {boolean} [collapsed]   the state at the start. Default `false`. It
 *   has no effect without `collapsible`.
 * @property {(state: { collapsed: boolean }) => void} [onToggle]   called after the
 *   list was collapsed or expanded, by the user or by code
 */

const PREFIX = 'bpd-list';

const MOVE_KEYS = [ 'ArrowDown', 'ArrowUp', 'Home', 'End' ];

// Makes the ids of several lists in one document unique.
let instances = 0;

/**
 * Create a findings list.
 *
 * @param {FindingsListOptions} [options]
 *
 * @return {{
 *   element: HTMLElement,
 *   update: () => void,
 *   setFindings: (findings: Iterable<Finding>) => void,
 *   getFilter: () => FindingsFilter,
 *   setFilter: (filter: Partial<FindingsFilter> | null) => void,
 *   getVisibleFindings: () => Finding[],
 *   setCurrentElement: (elementId: string | null) => void,
 *   isCollapsed: () => boolean,
 *   setCollapsed: (collapsed: boolean) => boolean,
 *   toggle: () => boolean,
 *   destroy: () => void
 * }}
 *
 * @throws {TypeError} if `diagnostics` has no `getAll`, or if there is no document
 * @throws {TypeError} if `collapsible` or `collapsed` is not a boolean
 */
export function createFindingsList(options) {
  options = options || {};

  const { diagnostics, container, onActivate } = options;

  if (diagnostics !== undefined && diagnostics !== null
      && (typeof diagnostics !== 'object' || typeof diagnostics.getAll !== 'function')) {
    throw new TypeError('"diagnostics" must be the service bpmPlusDiagnostics or a findings store.');
  }

  const doc = options.document || (container && container.ownerDocument) || globalThis.document;

  if (!doc || typeof doc.createElement !== 'function') {
    throw new TypeError('The findings list needs a document. Pass "document" or "container".');
  }

  const translate = safeTranslate(options.translate);

  const canActivate = typeof options.canActivate === 'function'
    ? options.canActivate
    : () => typeof onActivate === 'function';

  const formatTime = typeof options.formatTime === 'function' ? options.formatTime : defaultFormatTime;

  const { collapsible, collapsed: startCollapsed } = resolveCollapseOptions(options);

  const id = `${PREFIX}-${++instances}`;

  let filter = normalizeFilter(options.filter);
  let fixedFindings = options.findings ? [ ...options.findings ] : [];
  let currentElementId = null;
  let collapsed = collapsible && startCollapsed;
  let destroyed = false;

  // Makes the ids that the action buttons refer to unique in this list.
  let descriptions = 0;

  /** @type {Finding[]} */
  let visible = [];

  /**
   * @type {Map<string, {
   *   node: HTMLElement,
   *   button: HTMLElement | null,
   *   action: HTMLElement | null,
   *   signature: string,
   *   finding: Finding
   * }>}
   */
  let rows = new Map();

  // Structure --------------------------------------------------------------

  const root = create('section', PREFIX);

  root.setAttribute('role', 'region');
  root.setAttribute('aria-labelledby', `${id}-title`);

  // The list takes the focus only if the focused row goes away.
  root.tabIndex = -1;

  const header = create('div', `${PREFIX}__header`);

  const title = create('span', `${PREFIX}__title`, translate(TEXTS.TITLE));

  title.id = `${id}-title`;

  // Created empty. A screen reader announces every later change of its text.
  const status = create('span', `${PREFIX}__status`);

  status.setAttribute('role', 'status');

  const severityGroup = create('div', `${PREFIX}__severities`);

  severityGroup.setAttribute('role', 'group');
  severityGroup.setAttribute('aria-label', translate(TEXTS.FILTER_SEVERITY));

  const allButton = createFilterButton('', translate(TEXTS.ALL_SEVERITIES));

  severityGroup.append(allButton.node);

  const severityButtons = {};

  for (const severity of SEVERITIES) {
    const button = severityButtons[severity] = createFilterButton(severity, '');

    button.node.classList.add(`${PREFIX}__filter--${severity}`);
    button.node.prepend(createSeverityIcon(doc, severity));

    severityGroup.append(button.node);
  }

  const sourceSelect = create('select', `${PREFIX}__source`);

  sourceSelect.setAttribute('aria-label', translate(TEXTS.FILTER_SOURCE));

  header.append(title, status, severityGroup, sourceSelect);

  const table = create('table', `${PREFIX}__table`);

  table.setAttribute('aria-labelledby', `${id}-title`);

  const head = create('thead');
  const headRow = create('tr');

  for (const [ name, text ] of [
    [ 'message', TEXTS.COLUMN_MESSAGE ],
    [ 'element', TEXTS.COLUMN_ELEMENT ],
    [ 'source', TEXTS.COLUMN_SOURCE ]
  ]) {
    const cell = create('th', `${PREFIX}__head ${PREFIX}__head--${name}`, translate(text));

    cell.setAttribute('scope', 'col');
    headRow.append(cell);
  }

  head.append(headRow);

  const body = create('tbody');

  table.append(head, body);

  const empty = create('p', `${PREFIX}__empty`);

  const scroller = create('div', `${PREFIX}__body`);

  scroller.append(table, empty);

  root.append(header, scroller);

  // A list without the option `collapsible` gets none of these nodes.
  const disclosure = collapsible ? createCollapsibleHeader() : null;

  // Events -----------------------------------------------------------------

  severityGroup.addEventListener('click', (event) => {
    const button = closest(event.target, `.${PREFIX}__filter`, severityGroup);

    if (!button) {
      return;
    }

    const severity = button.getAttribute('data-severity');

    if (!severity) {
      return setFilter({ severities: [] });
    }

    const severities = filter.severities.includes(severity)
      ? filter.severities.filter((other) => other !== severity)
      : [ ...filter.severities, severity ];

    setFilter({ severities });
  });

  sourceSelect.addEventListener('change', () => {
    setFilter({ source: sourceSelect.value || null });
  });

  // A click anywhere in a row activates it. The button in the first cell is
  // the handle for the keyboard and for assistive technology.
  body.addEventListener('click', (event) => {
    const row = rowOf(event.target);

    if (!row) {
      return;
    }

    // The action is no part of the activation of its row. The handler comes
    // from the current finding. A row stays when only the handler changes.
    if (isActionButton(event.target)) {
      row.finding.action.onClick();

      return;
    }

    if (row.button && typeof onActivate === 'function') {
      onActivate(row.finding, event);
    }
  });

  // The arrow keys are a shortcut. Every row button stays a tab stop. The
  // arrow keys skip the action of a finding. It is a tab stop of its own.
  body.addEventListener('keydown', (event) => {
    if (!MOVE_KEYS.includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
      return;
    }

    const buttons = [ ...rows.values() ].map((row) => row.button).filter(Boolean);
    const index = buttons.indexOf(event.target);

    if (index === -1) {
      return;
    }

    const target = {
      ArrowDown: buttons[index + 1],
      ArrowUp: buttons[index - 1],
      Home: buttons[0],
      End: buttons[buttons.length - 1]
    }[event.key];

    event.preventDefault();

    if (target) {
      target.focus();
    }
  });

  // Rendering --------------------------------------------------------------

  function render() {
    if (destroyed) {
      return;
    }

    const findings = diagnostics ? diagnostics.getAll() : fixedFindings;

    const result = applyFilter(findings, filter);

    visible = result.visible;

    setText(status, describeStatus(visible.length, result.total, translate));

    allButton.node.setAttribute('aria-pressed', String(filter.severities.length === 0));

    for (const severity of SEVERITIES) {
      const button = severityButtons[severity];

      setText(button.label, describeSeverityCount(severity, result.counts[severity], translate));

      button.node.setAttribute('aria-pressed', String(filter.severities.includes(severity)));
    }

    if (disclosure) {
      renderCounts(findings);
    }

    renderSources(result.sources);
    renderRows();

    const isEmpty = visible.length === 0;

    table.hidden = isEmpty;
    empty.hidden = !isEmpty;

    setText(empty, isEmpty ? translate(result.total ? TEXTS.EMPTY_FILTERED : TEXTS.EMPTY) : '');
  }

  // The header of a collapsed list counts all findings. A filter that hides an
  // error must not hide it here too.
  function renderCounts(findings) {
    const { counts } = applyFilter(findings, normalizeFilter());

    setText(disclosure.counts, describeSeverityCounts(counts, translate));
  }

  function renderCollapsed() {
    root.classList.toggle(`${PREFIX}--collapsed`, collapsed);

    disclosure.button.setAttribute('aria-expanded', String(!collapsed));

    // The focus leaves the content before the content is hidden. Otherwise the
    // browser drops the focus and it falls back to the page.
    if (collapsed && root.contains(doc.activeElement)) {
      disclosure.button.focus();
    }

    disclosure.counts.hidden = !collapsed;

    // A hidden node leaves the tab order and the accessibility tree. The
    // status region stays, so it still announces the count.
    for (const node of [ severityGroup, sourceSelect, scroller ]) {
      node.hidden = collapsed;
    }
  }

  function renderSources(sources) {
    const signature = JSON.stringify(sources);

    if (sourceSelect.getAttribute('data-sources') !== signature) {
      sourceSelect.setAttribute('data-sources', signature);

      const all = create('option', '', translate(TEXTS.ALL_SOURCES));

      all.value = '';

      sourceSelect.replaceChildren(all, ...sources.map((source) => {
        const option = create('option', '', describeSource(source));

        option.value = source;

        return option;
      }));
    }

    sourceSelect.value = filter.source === null ? '' : filter.source;
  }

  function renderRows() {
    const focusedKey = focusedRowKey();
    const focusedIndex = focusedKey === null ? -1 : [ ...rows.keys() ].indexOf(focusedKey);
    const onAction = isActionButton(doc.activeElement);

    const next = new Map();

    for (const finding of visible) {
      const key = uniqueKey(finding, next);
      const view = describeFinding(finding);
      const known = rows.get(key);

      const row = known && known.signature === view.signature ? known : createRow(key, view);

      row.finding = finding;

      const scope = finding.scope || {};

      if (currentElementId !== null && scope.elementId === currentElementId) {
        row.node.setAttribute('aria-current', 'true');
      } else {
        row.node.removeAttribute('aria-current');
      }

      next.set(key, row);
    }

    rows = next;

    syncChildren(body, [ ...rows.values() ].map((row) => row.node));

    if (focusedKey !== null && !root.contains(doc.activeElement)) {
      restoreFocus(focusedKey, focusedIndex, onAction);
    }
  }

  // The focused row was replaced, moved or removed. Keep the focus in the
  // list. It goes to the same finding, else to a neighbour, else to the list.
  function restoreFocus(key, index, onAction) {
    const same = rows.get(key);
    const control = same && ((onAction && same.action) || same.button);

    if (control) {
      return control.focus();
    }

    // An action often removes its own finding. A user who presses the key once
    // more must not start a navigation or the action of another finding. The
    // list itself has no reaction to a key.
    if (onAction) {
      return root.focus();
    }

    const all = [ ...rows.values() ];

    const neighbour = [ ...all.slice(index), ...all.slice(0, index).reverse() ].find((row) => row.button);

    (neighbour ? neighbour.button : root).focus();
  }

  function describeFinding(finding) {
    const scope = finding.scope || {};

    const view = {
      severity: finding.severity,
      message: String(finding.message),
      detail: typeof finding.detail === 'string' ? finding.detail : '',
      element: describeScope(finding, { describeElement: options.describeElement, translate }),
      scopeType: scope.type,
      source: describeSource(finding.source),
      time: describeTime(finding.checkedAt),
      activatable: Boolean(canActivate(finding)),

      // The producer translated the label. The action of an entry shows in the
      // properties panel. The other scopes normally show none.
      action: scope.type === 'application' && isAction(finding.action) ? finding.action.label : ''
    };

    return { ...view, signature: JSON.stringify(view) };
  }

  function createRow(key, view) {
    const node = create('tr', `${PREFIX}__row ${PREFIX}__row--${view.severity}`);

    node.setAttribute('data-finding-key', key);

    // The message names the row. A screen reader reads it as the row header.
    const messageCell = create('th', `${PREFIX}__cell ${PREFIX}__cell--message`);

    messageCell.setAttribute('scope', 'row');

    const handle = create(view.activatable ? 'button' : 'span', `${PREFIX}__finding`);

    if (view.activatable) {
      handle.type = 'button';
      node.classList.add(`${PREFIX}__row--activatable`);
    }

    handle.append(
      createSeverityIcon(doc, view.severity),

      // The icon is decorative. The severity is part of the text.
      create('span', `${PREFIX}__severity`, `${severityName(view.severity, translate)}: `),
      create('span', `${PREFIX}__message`, view.message)
    );

    messageCell.append(handle);

    if (view.detail) {
      messageCell.append(create('span', `${PREFIX}__detail`, view.detail));
    }

    const elementCell = create(
      'td',
      `${PREFIX}__cell ${PREFIX}__cell--element ${PREFIX}__cell--scope-${view.scopeType}`,
      view.element
    );

    const sourceCell = create('td', `${PREFIX}__cell ${PREFIX}__cell--source`);

    sourceCell.append(create('span', `${PREFIX}__source-name`, view.source));

    if (view.time) {
      const time = create('time', `${PREFIX}__time`, translate(TEXTS.CHECKED_AT, { time: view.time.text }));

      time.setAttribute('datetime', view.time.iso);

      sourceCell.append(time);
    }

    const action = view.action ? createActionButton(view.action, handle) : null;

    if (action) {
      sourceCell.append(action);
    }

    node.append(messageCell, elementCell, sourceCell);

    return {
      node,
      button: view.activatable ? handle : null,
      action,
      signature: view.signature,
      finding: null
    };
  }

  // The name of the button is the label of the producer. Several rows can have
  // the same label, so the message of the finding describes the button.
  function createActionButton(label, message) {
    const button = create('button', `${PREFIX}__action`, label);

    message.id = `${id}-finding-${++descriptions}`;

    button.type = 'button';
    button.setAttribute('aria-describedby', message.id);

    return button;
  }

  function describeSource(source) {
    const label = typeof options.describeSource === 'function' ? options.describeSource(source) : null;

    return typeof label === 'string' && label.trim() ? label.trim() : String(source);
  }

  function describeTime(checkedAt) {
    if (typeof checkedAt !== 'number' || !Number.isFinite(checkedAt)) {
      return null;
    }

    const date = new Date(checkedAt);

    if (Number.isNaN(date.getTime())) {
      return null;
    }

    return { iso: date.toISOString(), text: String(formatTime(checkedAt)) };
  }

  function focusedRowKey() {
    const row = rowOf(doc.activeElement);

    return row ? row.node.getAttribute('data-finding-key') : null;
  }

  function rowOf(target) {
    const node = closest(target, `.${PREFIX}__row`, body);

    return node ? rows.get(node.getAttribute('data-finding-key')) || null : null;
  }

  function isActionButton(target) {
    return closest(target, `.${PREFIX}__action`, body) !== null;
  }

  // DOM helpers ------------------------------------------------------------

  function create(name, className, text) {
    const node = doc.createElement(name);

    if (className) {
      node.className = className;
    }

    if (text !== undefined) {
      node.textContent = text;
    }

    return node;
  }

  function createFilterButton(severity, text) {
    const node = create('button', `${PREFIX}__filter`);

    node.type = 'button';
    node.setAttribute('data-severity', severity);
    node.setAttribute('aria-pressed', 'false');

    const label = create('span', `${PREFIX}__filter-label`, text);

    node.append(label);

    return { node, label };
  }

  // The title moves into a button. It stays the whole name of the button and
  // of the region. The counts per severity stand in for the filter buttons
  // while the list is collapsed.
  function createCollapsibleHeader() {
    const button = create('button', `${PREFIX}__toggle`);
    const counts = create('span', `${PREFIX}__counts`);

    scroller.id = `${id}-body`;

    button.type = 'button';
    button.setAttribute('aria-controls', scroller.id);
    button.addEventListener('click', toggle);

    title.before(button);
    button.append(createToggleIcon(doc), title);

    status.after(counts);

    return { button, counts };
  }

  // API --------------------------------------------------------------------

  function setFilter(next) {
    filter = normalizeFilter(next, filter);

    render();
  }

  function setCollapsed(next) {
    if (typeof next !== 'boolean') {
      throw new TypeError('"collapsed" must be a boolean.');
    }

    if (!disclosure || destroyed || next === collapsed) {
      return collapsed;
    }

    collapsed = next;

    renderCollapsed();

    if (typeof options.onToggle === 'function') {
      options.onToggle({ collapsed });
    }

    return collapsed;
  }

  function toggle() {
    return setCollapsed(!collapsed);
  }

  const store = diagnostics && subscribable(diagnostics);

  const unsubscribe = store ? store.subscribe(() => render()) : null;

  render();

  if (disclosure) {
    renderCollapsed();
  }

  if (container) {
    container.append(root);
  }

  return {

    /** The root node of the list. */
    element: root,

    /** Read the findings again and render. Labels are computed again too. */
    update: render,

    /** Replace the fixed list. It has no effect on a list with `diagnostics`. */
    setFindings(findings) {
      fixedFindings = findings ? [ ...findings ] : [];

      render();
    },

    getFilter() {
      return { severities: [ ...filter.severities ], source: filter.source };
    },

    /** Change the filter. A field that is left out keeps its value. */
    setFilter,

    /** The findings that pass the filter, in the order of the rows. */
    getVisibleFindings() {
      return [ ...visible ];
    },

    /** Mark the rows of one element with `aria-current`. */
    setCurrentElement(elementId) {
      currentElementId = typeof elementId === 'string' && elementId ? elementId : null;

      render();
    },

    /** Tell whether only the header is shown. */
    isCollapsed() {
      return collapsed;
    },

    /**
     * Collapse or expand the list. Returns the new state. It does nothing on a
     * list without `collapsible`.
     */
    setCollapsed,

    /** Switch between collapsed and expanded. Returns the new state. */
    toggle,

    /** Remove the list from the document and stop following changes. */
    destroy() {
      if (destroyed) {
        return;
      }

      destroyed = true;

      if (unsubscribe) {
        unsubscribe();
      }

      root.remove();
    }
  };
}

// The service has `getStore()`. A store has `subscribe()` itself.
function subscribable(diagnostics) {
  if (typeof diagnostics.subscribe === 'function') {
    return diagnostics;
  }

  const store = typeof diagnostics.getStore === 'function' ? diagnostics.getStore() : null;

  return store && typeof store.subscribe === 'function' ? store : null;
}

// Keys from a store are unique. A fixed list may repeat one.
function uniqueKey(finding, taken) {
  const key = String(finding.key);

  let unique = key;

  for (let count = 2; taken.has(unique); count++) {
    unique = `${key}#${count}`;
  }

  return unique;
}

// Change the text only if it differs. A status region announces changes only.
function setText(node, text) {
  if (node.textContent !== text) {
    node.textContent = text;
  }
}

// Bring the children into the given order. Nodes that are in place stay
// untouched, so a focused button keeps the focus.
function syncChildren(parent, nodes) {
  const wanted = new Set(nodes);

  for (const child of [ ...parent.children ]) {
    if (!wanted.has(child)) {
      child.remove();
    }
  }

  nodes.forEach((node, index) => {
    if (parent.children[index] !== node) {
      parent.insertBefore(node, parent.children[index] || null);
    }
  });
}

function closest(target, selector, boundary) {
  const node = target && typeof target.closest === 'function' ? target.closest(selector) : null;

  return node && boundary.contains(node) ? node : null;
}

function defaultFormatTime(checkedAt) {
  return new Date(checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
