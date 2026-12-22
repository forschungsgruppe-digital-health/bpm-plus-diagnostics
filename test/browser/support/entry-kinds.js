// A synthetic properties provider with one entry per kind of the panel, for the
// tests of the message box (issue #85). It works in bpmn-js and in dmn-js.
//
// An entry kind that the installed panel does not have is left out. The panel
// 3.35.1 has no JSON editor and no checkbox group. `SimpleEntry` is missing,
// because the panel renders no message for it.
import * as Panel from '@bpmn-io/properties-panel';
import { jsx } from '@bpmn-io/properties-panel/preact/jsx-runtime';

const options = () => [ { value: 'a', label: 'Synthetic option A' }, { value: 'b', label: 'Synthetic option B' } ];

/** The component of the panel and its own properties, per entry id. */
const KINDS = {
  'kind-text': [ 'TextFieldEntry', {} ],
  'kind-textarea': [ 'TextAreaEntry', {} ],
  'kind-number': [ 'NumberFieldEntry', {} ],
  'kind-select': [ 'SelectEntry', { getOptions: options } ],
  'kind-checkbox-1': [ 'CheckboxEntry', {} ],
  'kind-checkbox-2': [ 'CheckboxEntry', {} ],
  'kind-checkbox-described': [ 'CheckboxEntry', { description: 'Synthetic description.' } ],
  'kind-checkbox-3': [ 'CheckboxEntry', {} ],
  'kind-described': [ 'TextFieldEntry', { description: 'Synthetic description.' } ],
  'kind-tooltip': [ 'TextFieldEntry', { tooltip: 'Synthetic tooltip.' } ],
  'kind-feel': [ 'FeelEntry', { feel: 'required' } ],
  'kind-feel-number': [ 'FeelNumberEntry', { feel: 'optional' } ],
  'kind-feel-textarea': [ 'FeelTextAreaEntry', { feel: 'optional' } ],
  'kind-feel-checkbox': [ 'FeelCheckboxEntry', { feel: 'optional' } ],
  'kind-feel-toggle': [ 'FeelToggleSwitchEntry', { feel: 'optional' } ],
  'kind-templating': [ 'TemplatingEntry', {} ],
  'kind-feel-templating': [ 'FeelTemplatingEntry', { feel: 'optional' } ],
  'kind-json': [ 'JsonEditorEntry', {} ]
};

/** The panel renders no message for a toggle switch, in both peer sets. */
export const TOGGLE_ID = 'kind-toggle';

/** The panel renders a message at a checkbox of a group, not at the group itself. */
const GROUP_ID = 'kind-group';

const NESTED = { 'text': 'TextFieldEntry', 'checkbox-1': 'CheckboxEntry', 'checkbox-2': 'CheckboxEntry' };

const debounce = (callback) => callback;

function entryOf(id, name, properties = {}) {
  const Component = Panel[name];

  return {
    id,
    component: ({ element }) => jsx(Component, {
      id,
      element,
      label: `Synthetic ${id}`,
      debounce,
      getValue: () => undefined,
      setValue() {},
      ...properties
    }),
    isEdited: () => false
  };
}

const nestedEntries = (prefix) => (
  Object.entries(NESTED).map(([ id, name ]) => entryOf(`${prefix}-${id}`, name))
);

/** The entries with a message, in the order of the panel. */
export const ENTRY_IDS = Object.keys(KINDS).filter((id) => Panel[KINDS[id][0]]);

/** The checkboxes of a checkbox group. */
export const GROUP_ENTRY_IDS = Panel.CheckboxGroup ? options().map(({ value }) => `${GROUP_ID}-${value}`) : [];

/** The entries inside a collapsible entry, inside a list entry and inside a list group. */
export const NESTED_ENTRY_IDS = [ 'collapsible', 'list', 'item' ].flatMap(
  (prefix) => Object.keys(NESTED).map((id) => `${prefix}-${id}`)
);

const collapsible = {
  id: 'kind-collapsible',
  component: ({ element }) => jsx(Panel.CollapsibleEntry, {
    id: 'kind-collapsible',
    element,
    label: 'Synthetic collapsible entry',
    open: true,
    entries: nestedEntries('collapsible')
  })
};

const list = {
  id: 'kind-list',
  component: ({ element }) => jsx(Panel.ListEntry, {
    id: 'kind-list',
    element,
    label: 'Synthetic list entry',
    open: true,
    items: [ {} ],
    onAdd() {},
    onRemove() {},
    component: () => jsx(Panel.CollapsibleEntry, {
      id: 'kind-list-item',
      element,
      label: 'Synthetic item',
      open: true,
      entries: nestedEntries('list')
    })
  })
};

class EntryKindsProvider {
  constructor(propertiesPanel) {

    // The groups are created once. A new component per call would mount new entries.
    this._groups = [
      {
        id: 'kinds',
        label: 'Synthetic kinds',
        component: Panel.Group,
        entries: [
          ...ENTRY_IDS.map((id) => entryOf(id, ...KINDS[id])),
          ...(Panel.CheckboxGroup ? [ entryOf(GROUP_ID, 'CheckboxGroup', { options: options() }) ] : []),
          entryOf(TOGGLE_ID, 'ToggleSwitchEntry'),
          collapsible,
          list
        ]
      },
      {
        id: 'kinds-list',
        label: 'Synthetic list',
        component: Panel.ListGroup,
        items: [ { id: 'kinds-list-item', label: 'Synthetic item', autoOpen: true, entries: nestedEntries('item') } ]
      }
    ];

    propertiesPanel.registerProvider(500, this);
  }

  getGroups() {
    return () => this._groups;
  }
}

EntryKindsProvider.$inject = [ 'propertiesPanel' ];

export default {
  __init__: [ 'entryKindsProvider' ],
  entryKindsProvider: [ 'type', EntryKindsProvider ]
};
