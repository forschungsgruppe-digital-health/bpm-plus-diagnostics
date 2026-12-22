// A synthetic properties provider. It adds the group "Synthetic terminology"
// with three entries. The entries are the places of the sketch numbers 5, 6
// and 7. The group carries the badge of number 4.
//
// The provider works in bpmn-js-properties-panel and in
// dmn-js-properties-panel. Both call `getGroups(element)` and both render the
// entries of `@bpmn-io/properties-panel`. The provider reads no findings. The
// panel shows them because the panel adapter sends them.
import { Group, TextFieldEntry, isTextFieldEntryEdited } from '@bpmn-io/properties-panel';
import { jsx } from '@bpmn-io/properties-panel/preact/jsx-runtime';

import { ANNOTATION_ID, CODING, ENTRIES, GROUP_ID } from './data.js';

function attributeEntry({ id, label, attribute, injector }) {
  const modeling = injector.get('modeling');
  const debounce = injector.get('debounceInput');

  const component = ({ element }) => jsx(TextFieldEntry, {
    id,
    element,
    label,
    debounce,
    getValue: () => element.businessObject.get(attribute) || '',
    setValue: (value) => modeling.updateProperties(element, { [attribute]: value || undefined })
  });

  return { id, component, isEdited: isTextFieldEntryEdited };
}

// The search field keeps its text in the entry. The demo searches nothing.
function searchEntry({ injector }) {
  const debounce = injector.get('debounceInput');

  let text = '';

  const component = ({ element }) => jsx(TextFieldEntry, {
    id: ENTRIES.SEARCH,
    element,
    label: 'Search concept',
    placeholder: 'Search synthetic codes',
    debounce,
    getValue: () => text,
    setValue: (value) => { text = value || ''; }
  });

  return { id: ENTRIES.SEARCH, component, isEdited: isTextFieldEntryEdited };
}

/**
 * Create the provider module for one notation.
 *
 * @param {string} type   the moddle type that carries the demo attributes
 *
 * @return {Object} a diagram-js module
 */
export function createProviderModule(type) {

  class DemoTerminologyProvider {
    constructor(propertiesPanel, injector) {
      this._injector = injector;
      this._entries = null;

      propertiesPanel.registerProvider(400, this);
    }

    // The entries are created once. The panel compares the components by
    // identity. A new component per call would mount a new field on every
    // change and drop the focus.
    _getEntries() {
      const injector = this._injector;

      if (!this._entries) {
        this._entries = [
          attributeEntry({ id: ENTRIES.ANNOTATION_ID, label: 'Annotation ID', attribute: ANNOTATION_ID, injector }),
          attributeEntry({ id: ENTRIES.CODING, label: 'Coding', attribute: CODING, injector }),
          searchEntry({ injector })
        ];
      }

      return this._entries;
    }

    getGroups(element) {
      return (groups) => {
        const businessObject = element && element.businessObject;

        if (!businessObject || !businessObject.$instanceOf || !businessObject.$instanceOf(type)) {
          return groups;
        }

        return [ ...groups, {
          id: GROUP_ID,
          label: 'Synthetic terminology',
          component: Group,
          entries: this._getEntries()
        } ];
      };
    }
  }

  DemoTerminologyProvider.$inject = [ 'propertiesPanel', 'injector' ];

  return {
    __init__: [ 'demoTerminologyProvider' ],
    demoTerminologyProvider: [ 'type', DemoTerminologyProvider ]
  };
}
