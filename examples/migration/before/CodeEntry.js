// Before the migration: the entry sends its error to the panel itself.
//
// docs/migration-guide.md shows this file.
// test/browser/docs-samples/migration.test.js runs it.

// #region before
import { TextFieldEntry } from '@bpmn-io/properties-panel';
import { h } from '@bpmn-io/properties-panel/preact';
import { useState } from '@bpmn-io/properties-panel/preact/hooks';
import { useService } from 'bpmn-js-properties-panel';

import { usePropertiesPanelErrors } from '../usePropertiesPanelError.js';

export function CodeEntry({ element, id }) {
  const eventBus = useService('eventBus');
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

  // The hook reads the complete error map of the panel, adds the own error
  // and fires `propertiesPanel.setErrors` with the result.
  usePropertiesPanelErrors({ [id]: error }, eventBus);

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
