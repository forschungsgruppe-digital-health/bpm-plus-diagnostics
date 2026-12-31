// A foreign sender for the panel adapter tests.
//
// `usePropertiesPanelErrors` is a copy of the hook that
// bpmn-extension-medical-terminology (MIT, same research group) shipped up to
// version 1.0.0-rc.4 as
// extension/src/properties-panel/usePropertiesPanelError.js. Since
// 1.0.0-rc.5 that extension reports findings itself and the hook is gone. It
// reads the complete error map of the panel through the deprecated
// `useErrors()` and fires it back through `propertiesPanel.setErrors`. This
// copy proves the echo handling with the real panel and its real render
// timing.
import { useErrors } from '@bpmn-io/properties-panel';
import { h } from '@bpmn-io/properties-panel/preact';
import { useEffect, useRef, useState } from '@bpmn-io/properties-panel/preact/hooks';

/**
 * Publish entry-owned errors through the properties panel error context.
 *
 * The properties panel event replaces the complete error map. Preserve errors
 * contributed by other entries and restore temporarily displaced host errors.
 */
export function usePropertiesPanelErrors(localErrors, eventBus) {
  const panelErrors = useErrors();
  const panelErrorsRef = useRef(panelErrors);
  const publishedErrorsRef = useRef({});
  const displacedErrorsRef = useRef({});
  const normalizedLocalErrors = normalizeErrors(localErrors);
  const localErrorsSignature = JSON.stringify(normalizedLocalErrors);

  panelErrorsRef.current = panelErrors;

  useEffect(() => {
    if (!eventBus?.on || !eventBus?.off) {
      return;
    }

    const handleSetErrors = ({ errors = {} }) => {
      for (const [id, publishedError] of Object.entries(publishedErrorsRef.current)) {
        if (errors[id] === publishedError) {
          continue;
        }

        if (errors[id]) {
          displacedErrorsRef.current[id] = errors[id];
        } else {
          delete displacedErrorsRef.current[id];
        }
      }

      panelErrorsRef.current = errors;
    };

    eventBus.on('propertiesPanel.setErrors', handleSetErrors);
    return () => eventBus.off('propertiesPanel.setErrors', handleSetErrors);
  }, [eventBus]);

  useEffect(() => {
    if (!eventBus) {
      return;
    }

    const currentErrors = panelErrorsRef.current || {};
    const publishedErrors = publishedErrorsRef.current;
    const displacedErrors = displacedErrorsRef.current;
    const nextErrors = { ...currentErrors };
    let changed = false;

    for (const [id, publishedError] of Object.entries(publishedErrors)) {
      if (normalizedLocalErrors[id]) {
        continue;
      }

      if (currentErrors[id] === publishedError) {
        if (displacedErrors[id]) {
          nextErrors[id] = displacedErrors[id];
        } else {
          delete nextErrors[id];
        }
        changed = true;
      }

      delete publishedErrors[id];
      delete displacedErrors[id];
    }

    for (const [id, localError] of Object.entries(normalizedLocalErrors)) {
      if (!publishedErrors[id] && currentErrors[id] && currentErrors[id] !== localError) {
        displacedErrors[id] = currentErrors[id];
      }

      publishedErrors[id] = localError;

      if (currentErrors[id] !== localError) {
        nextErrors[id] = localError;
        changed = true;
      }
    }

    if (changed) {
      publishErrors(eventBus, panelErrorsRef, nextErrors);
    }
  }, [eventBus, localErrorsSignature]);

  useEffect(() => {
    return () => {
      const currentErrors = panelErrorsRef.current || {};
      const publishedErrors = publishedErrorsRef.current;
      const displacedErrors = displacedErrorsRef.current;
      const nextErrors = { ...currentErrors };
      let changed = false;

      for (const [id, publishedError] of Object.entries(publishedErrors)) {
        if (currentErrors[id] !== publishedError) {
          continue;
        }

        if (displacedErrors[id]) {
          nextErrors[id] = displacedErrors[id];
        } else {
          delete nextErrors[id];
        }
        changed = true;
      }

      if (eventBus && changed) {
        eventBus.fire('propertiesPanel.setErrors', { errors: nextErrors });
      }
    };
  }, [eventBus]);

  const resolvedErrors = { ...panelErrors };

  for (const [id, publishedError] of Object.entries(publishedErrorsRef.current)) {
    if (!normalizedLocalErrors[id] && resolvedErrors[id] === publishedError) {
      delete resolvedErrors[id];
    }
  }

  return {
    ...resolvedErrors,
    ...normalizedLocalErrors
  };
}

function normalizeErrors(errors = {}) {
  return Object.fromEntries(
    Object.entries(errors).filter(([, error]) => Boolean(error))
  );
}

function publishErrors(eventBus, panelErrorsRef, errors) {
  panelErrorsRef.current = errors;
  eventBus.fire('propertiesPanel.setErrors', { errors });
}

/**
 * Create a properties provider with one entry that runs the hook. The test
 * sets the local errors of the entry from outside.
 *
 * @param {{ on: Function, off: Function, fire: Function }} eventBus
 * @param {Object} [options]
 * @param {string} [options.entryId]
 * @param {(element: Object) => boolean} [options.appliesTo]   the elements that get the entry
 *
 * @return {{ provider: Object, setLocalErrors: (errors: Record<string, string>) => void, isMounted: () => boolean }}
 */
export function createEchoingProvider(eventBus, { entryId = 'bpd-test-echo', appliesTo = () => true } = {}) {
  let localErrors = {};
  let mounted = 0;

  /** @type {Set<() => void>} */
  const listeners = new Set();

  function EchoEntry() {
    const [ , update ] = useState(0);

    useEffect(() => {
      const listener = () => update((count) => count + 1);

      listeners.add(listener);
      mounted++;

      return () => {
        listeners.delete(listener);
        mounted--;
      };
    }, []);

    const errors = usePropertiesPanelErrors(localErrors, eventBus);

    return h('div', { 'class': 'bio-properties-panel-entry', 'data-entry-id': entryId }, errors[entryId] || '');
  }

  return {
    provider: {
      getGroups(element) {
        return (groups) => {
          const general = groups.find((group) => group.id === 'general');

          if (general && appliesTo(element)) {
            general.entries.push({ id: entryId, component: EchoEntry });
          }

          return groups;
        };
      }
    },

    setLocalErrors(errors) {
      localErrors = errors;

      for (const listener of [ ...listeners ]) {
        listener();
      }
    },

    isMounted: () => mounted > 0
  };
}
