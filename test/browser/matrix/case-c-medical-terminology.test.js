// Integration matrix, case c: the library next to
// bpmn-extension-medical-terminology.
//
// THIS FILE RUNS A TEST DOUBLE, not the extension. The double is
// `support/medical-terminology-double.js`. It stands for an extension with
// the older hook: it runs a verbatim copy of the hook
// `usePropertiesPanelErrors` and fires `medicalTerminology.error` with the
// payload of the extension, as the versions up to 1.0.0-rc.4 did. The real
// package is no devDependency, see docs/testing.md.
//
// `case-c-medical-terminology.real.test.js` runs the same checks against the
// real extension. It is opt-in, see docs/testing.md.
import { describeMedicalTerminologyCase } from './support/medical-terminology-suite.js';

import {
  TerminologyRequestErrorDouble,
  createMedicalTerminologyDouble,
  searchErrorMessage
} from './support/medical-terminology-double.js';

import { waitFor } from './support/host.js';

const interpolate = (template, replacements = {}) => {
  return template.replace(/{([^}]+)}/g, (match, name) => (name in replacements ? replacements[name] : match));
};

describeMedicalTerminologyCase('matrix c: next to medical-terminology (test double)', () => {
  let double = null;

  return {
    modules() {
      double = createMedicalTerminologyDouble();

      return [ double.module ];
    },

    config: {},

    async open(host) {
      await host.select('Task_1', 'Synthetic task');
      await waitFor(() => double.isMounted());
    },

    async failSearch(host, error) {
      double.failSearch(error);
    },

    async clearSearch() {
      double.clearSearch();
    },

    isOpen: () => double.isMounted(),

    inlineMessage: (error) => searchErrorMessage(error, 'LOINC', interpolate),

    createError: ({ message, ...properties }) => new TerminologyRequestErrorDouble(message, properties)
  };
});
