// TEST DOUBLE of bpmn-extension-medical-terminology. This is NOT the extension.
//
// The double stands for an extension with the older hook. Up to version
// 1.0.0-rc.4 the extension sent its panel errors with the hook
// `usePropertiesPanelErrors`. Since 1.0.0-rc.5 it reports findings to this
// library itself and the hook is gone. bpmn-extension-fhir-mapping still uses
// a copy of the hook. The real package is no devDependency, see
// docs/testing.md. This double rebuilds the two error paths of the older
// versions that reach a host.
//
// 1. Panel errors. The entry `medical-terminology` runs the hook
//    `usePropertiesPanelErrors`. The hook reads the complete error map of the
//    panel and sends it back through `propertiesPanel.setErrors` with its own
//    errors in it. The hook here is the verbatim copy in
//    `test/browser/support/legacy-errors-hook.js`. The entry calls it with the
//    same four entry ids as `AnnotationListEntry.js` of the extension.
// 2. The event `medicalTerminology.error`. A failed search fires it once with
//    the payload `{ element, error, operation: 'search', providerId }`.
//    `medical-terminology-events.js` turns it into findings.
//
// Sources in the extension (version 1.0.0-rc.2):
//
// - `extension/src/properties-panel/usePropertiesPanelError.js`
// - `extension/src/properties-panel/error-contract.js`
// - `extension/src/properties-panel/entries/AnnotationListEntry.js`
// - `extension/src/properties-panel/entries/PropertiesPanelErrorEntry.js`
// - `extension/src/properties-panel/TerminologyPropertiesProvider.js`
// - `extension/src/core/TerminologyRequestError.js`
//
// The double has no search field, no providers and no annotations. A test
// calls `failSearch(error)` instead of typing into the search field.
// `case-c-medical-terminology.real.test.js` runs the same checks against the
// real extension when `BPD_MT_PATH` points to a checkout.
import { useError } from '@bpmn-io/properties-panel';
import { h } from '@bpmn-io/properties-panel/preact';
import { useEffect, useState } from '@bpmn-io/properties-panel/preact/hooks';

import { usePropertiesPanelErrors } from '../../support/legacy-errors-hook.js';

// extension/src/properties-panel/error-contract.js
export const MEDICAL_TERMINOLOGY_ENTRY_ID = 'medical-terminology';
export const ANNOTATION_ID_ENTRY_ID = 'annotation-id';
export const ANNOTATION_SEARCH_ENTRY_ID = 'annotation-search';
export const ANNOTATION_FORM_ENTRY_ID = 'annotation-form';
export const TERMINOLOGY_ERROR_EVENT = 'medicalTerminology.error';

/** The id of the group. It equals the id of the list entry. */
export const MEDICAL_TERMINOLOGY_GROUP_ID = 'medical-terminology';

const LOW_PRIORITY = 500;

/**
 * Double of `TerminologyRequestError`. The extension does not export the
 * class. A host reads `kind`, `host` and `status` from the thrown value.
 */
export class TerminologyRequestErrorDouble extends Error {

  constructor(message, { kind, host, status, cause } = {}) {
    super(message, cause ? { cause } : undefined);

    this.name = 'TerminologyRequestError';
    this.kind = kind || 'network';
    this.host = host;
    this.status = status;
  }
}

/**
 * The inline text of a failed search, as `getSearchErrorMessage` builds it.
 *
 * @param {{ kind?: string, status?: number }} error
 * @param {string} providerName
 * @param {(template: string, replacements?: Object) => string} translate
 *
 * @return {string}
 */
export function searchErrorMessage(error, providerName, translate) {
  if (error?.kind === 'authorization') {
    return translate('{providerName} denied access. Check the server credentials and permissions.', { providerName });
  }

  if (error?.kind === 'server' && (error.status === 400 || error.status === 404)) {
    return translate(
      '{providerName} could not answer this request (HTTP {status}). The configured value set or version may not exist on this server.',
      { providerName, status: error.status }
    );
  }

  if (error?.kind === 'server') {
    return translate(
      '{providerName} is currently unavailable (HTTP {status}). Please try again later.',
      { providerName, status: error.status }
    );
  }

  if (error?.kind === 'data') {
    return translate(
      '{providerName} returned invalid terminology data. Check the server compatibility and try again.',
      { providerName }
    );
  }

  if (error?.kind === 'redirect') {
    return translate(
      '{providerName} redirected the search request. Use a redirect-free endpoint or a host-owned same-origin endpoint.',
      { providerName }
    );
  }

  if (error?.kind === 'timeout') {
    return translate('{providerName} did not respond in time. Please try again.', { providerName });
  }

  return translate('{providerName} could not be reached. Check your network connection and server URL.', { providerName });
}

// Double of `PropertiesPanelErrorEntry`. It reads the panel error through the
// deprecated `useError(id)`, like the extension.
function PropertiesPanelErrorEntry({ children, id, localError, suppressError }) {
  const globalError = useError(id);

  const error = globalError && globalError !== suppressError ? globalError : localError;

  if (!children && !error) {
    return null;
  }

  return h(
    'div',
    { 'class': `bio-properties-panel-entry ${error ? 'has-error' : ''}`.trim(), 'data-entry-id': id },
    children,
    error ? h('div', { 'class': 'bio-properties-panel-error' }, error) : null
  );
}

/**
 * Create the double. It returns a diagram-js module and the controls that
 * stand for the user and the terminology server.
 *
 * @param {Object} [options]
 * @param {string} [options.providerId]
 * @param {string} [options.providerName]
 *
 * @return {{
 *   module: Object,
 *   failSearch: (error: unknown) => void,
 *   clearSearch: () => void,
 *   isMounted: () => boolean
 * }}
 */
export function createMedicalTerminologyDouble({ providerId = 'loinc', providerName = 'LOINC' } = {}) {

  // The state of the open search. The extension keeps it in the entry.
  let searchError;

  let mounted = null;

  /** @type {Set<() => void>} */
  const listeners = new Set();

  const update = () => [ ...listeners ].forEach((listener) => listener());

  let services = null;

  // Double of `AnnotationListEntry`, reduced to its error handling.
  function AnnotationListEntry({ element, id }) {
    const [ , render ] = useState(0);

    useEffect(() => {
      const listener = () => render((count) => count + 1);

      listeners.add(listener);
      mounted = element;

      return () => {
        listeners.delete(listener);
        mounted = null;

        // The search belongs to the entry. It ends when the entry unmounts.
        searchError = undefined;
      };
    }, [ element ]);

    const idError = undefined;
    const formError = undefined;

    const localEntryError = searchError || formError || idError;

    const panelErrors = usePropertiesPanelErrors({
      [id]: localEntryError,
      [ANNOTATION_ID_ENTRY_ID]: idError,
      [ANNOTATION_SEARCH_ENTRY_ID]: searchError,
      [ANNOTATION_FORM_ENTRY_ID]: formError
    }, services.eventBus);

    const entryError = panelErrors[id];

    const displayedEntryError = localEntryError && entryError === localEntryError ? undefined : entryError;

    return h(
      'div',
      { 'class': 'bpd-test-terminology' },
      h(
        PropertiesPanelErrorEntry,
        { id: ANNOTATION_SEARCH_ENTRY_ID, localError: searchError },
        h('label', { 'class': 'bio-properties-panel-label' }, 'Search')
      ),
      h(PropertiesPanelErrorEntry, { id: ANNOTATION_FORM_ENTRY_ID, localError: formError }),
      h(PropertiesPanelErrorEntry, { id, localError: displayedEntryError, suppressError: localEntryError })
    );
  }

  // Double of `TerminologyPropertiesProvider`.
  function TerminologyPropertiesProvider(propertiesPanel, translate, eventBus) {
    services = { translate, eventBus };

    propertiesPanel.registerProvider(LOW_PRIORITY, this);
  }

  TerminologyPropertiesProvider.$inject = [ 'propertiesPanel', 'translate', 'eventBus' ];

  TerminologyPropertiesProvider.prototype.getGroups = function(element) {
    return (groups) => {
      const entries = [];

      // The extension annotates tasks and other flow elements, not the process.
      if (element.businessObject && element.businessObject.$instanceOf('bpmn:FlowNode')) {
        entries.push({ id: MEDICAL_TERMINOLOGY_ENTRY_ID, component: AnnotationListEntry });
      }

      groups.push({
        id: MEDICAL_TERMINOLOGY_GROUP_ID,
        label: services.translate('Medical terminology'),
        entries
      });

      return groups;
    };
  };

  return {

    // The service name of the extension. A collision would show here.
    module: {
      __init__: [ 'terminologyPropertiesProvider' ],
      terminologyPropertiesProvider: [ 'type', TerminologyPropertiesProvider ]
    },

    /**
     * A search of the mounted entry fails. This is the `catch` block of
     * `runSearch` in the extension: set the inline error, then fire the event.
     */
    failSearch(error) {
      if (!mounted) {
        throw new Error('the terminology entry is not mounted');
      }

      searchError = searchErrorMessage(error, providerName, services.translate);

      update();

      services.eventBus.fire(TERMINOLOGY_ERROR_EVENT, {
        element: mounted,
        error,
        operation: 'search',
        providerId
      });
    },

    /**
     * The user starts a new search or discards it. The inline error goes
     * away. The extension fires no event for that.
     */
    clearSearch() {
      searchError = undefined;

      update();
    },

    isMounted: () => mounted !== null
  };
}
