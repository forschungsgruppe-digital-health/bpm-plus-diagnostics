// After the migration: the entry reports a finding. The hook stays as the
// fallback for a host without the diagnostics service.
//
// docs/migration-guide.md shows this file.
// test/browser/docs-samples/migration.test.js runs it.

// #region after
import { TextFieldEntry } from '@bpmn-io/properties-panel';
import { h } from '@bpmn-io/properties-panel/preact';
import { useEffect, useState } from '@bpmn-io/properties-panel/preact/hooks';
import { useService } from 'bpmn-js-properties-panel';

import { usePropertiesPanelErrors } from '../usePropertiesPanelError.js';

import { reportEntryError } from './findings.js';

export function CodeEntry({ element, id }) {
  const eventBus = useService('eventBus');
  const injector = useService('injector');
  const modeling = useService('modeling');
  const translate = useService('translate');
  const debounce = useService('debounceInput');
  const codeLookup = useService('sampleCodeLookup');

  const [ failure, setFailure ] = useState(null);

  const setValue = (value) => {
    modeling.updateProperties(element, { name: value });

    codeLookup.find(value).then(
      () => setFailure(null),
      () => setFailure({ element, message: translate('The code could not be checked.') })
    );
  };

  // The panel keeps this component when the selection changes. A failure of
  // another element is no error of this one.
  const error = failure && failure.element === element ? failure.message : null;

  // No import of the library and no `$inject`. The lookup returns a falsy
  // value in a host without the diagnostics service.
  const diagnostics = injector.get('bpmPlusDiagnostics', false);

  // With the service: report the finding. The panel adapter sends the map.
  useEffect(() => {
    if (diagnostics) {
      reportEntryError(diagnostics, element, id, error);
    }
  }, [ diagnostics, element, id, error ]);

  // The error lives in this component. Withdraw the finding with it.
  useEffect(() => () => {
    if (diagnostics) {
      reportEntryError(diagnostics, element, id, null);
    }
  }, [ diagnostics, element, id ]);

  // Without the service: the hook sends the error as before.
  usePropertiesPanelErrors(diagnostics ? {} : { [id]: error }, eventBus);

  return h(TextFieldEntry, {
    element,
    id,
    label: translate('Code'),
    getValue: () => element.businessObject.name || '',
    setValue,
    debounce
  });
}
// #endregion
