// Integration matrix, case c, OPT-IN: the library next to the real
// bpmn-extension-medical-terminology.
//
// The package is no devDependency, see docs/testing.md, so CI skips this
// suite. It runs when `BPD_MT_PATH` points to a local checkout of the
// extension. The checkout needs its own `node_modules`. The checks were
// written for the versions with the hook `usePropertiesPanelErrors`, up to
// 1.0.0-rc.4.
//
//   BPD_MT_PATH=../bpmn-extension-medical-terminology npm run test:browser -- matrix/case-c
//
// The checks are the ones of the test double in
// `case-c-medical-terminology.test.js`. Here the real entry of the extension
// runs the real hook, and a real search fails in a synthetic registry.
import { describe, expect, inject, it } from 'vitest';

import {
  TERMINOLOGY_ERROR_EVENT,
  TerminologyModdleDescriptor,
  TerminologyPropertiesPanelModule,
  createTerminologyModule
} from 'bpd-opt-in/medical-terminology';

import { describeMedicalTerminologyCase } from './support/medical-terminology-suite.js';

import { searchErrorMessage } from './support/medical-terminology-double.js';

import { waitFor } from './support/host.js';

const version = inject('medicalTerminology');

const interpolate = (template, replacements = {}) => {
  return template.replace(/{([^}]+)}/g, (match, name) => (name in replacements ? replacements[name] : match));
};

const PROVIDER = { id: 'loinc', displayName: 'LOINC', systemUri: 'http://loinc.org' };

const GROUP = '[data-group-id="group-medical-terminology"]';

function controlByLabel(root, text) {
  const label = [ ...root.querySelectorAll('label') ].find((node) => node.textContent.trim().startsWith(text));

  if (!label) {
    return null;
  }

  return label.control || label.parentElement.querySelector('input, select, textarea');
}

function setValue(control, value, eventName) {
  const prototype = control instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;

  // Preact reads the value from the DOM node in its event handler.
  Object.getOwnPropertyDescriptor(prototype, 'value').set.call(control, value);

  control.dispatchEvent(new Event(eventName, { bubbles: true }));
}

describe.skipIf(version)('matrix c: next to the real medical-terminology', () => {

  // The reason shows in the report of a run without the checkout.
  it.skip('is skipped: BPD_MT_PATH is not set. The test double covers the case.', () => {});
});

describe.runIf(version)(`the real extension ${version}`, () => {

  it('exports what the case needs', () => {
    expect(TERMINOLOGY_ERROR_EVENT).toBe('medicalTerminology.error');
    expect(typeof createTerminologyModule).toBe('function');
    expect(TerminologyPropertiesPanelModule).toBeTruthy();
    expect(TerminologyModdleDescriptor.prefix).toBe('mt');
  });
});

if (version) {
  describeMedicalTerminologyCase(`matrix c: next to medical-terminology ${version} (real extension)`, () => {

    // The error of the next search. The registry is synthetic. Everything
    // else is the extension.
    let nextError = null;
    let searches = 0;

    const terminologyRegistry = {
      listProviders: () => [ PROVIDER ],
      async search() {
        searches++;

        throw nextError;
      },
      on() {},
      off() {}
    };

    const form = (host) => host.panel.querySelector(`${GROUP} .annotation-form`);

    return {
      modules: () => [ TerminologyPropertiesPanelModule, createTerminologyModule({ terminologyRegistry }) ],

      config: { moddleExtensions: { mt: TerminologyModdleDescriptor } },

      async open(host) {
        await host.select('Task_1', 'Synthetic task');
        await waitFor(() => host.panel.querySelector(GROUP));

        const group = host.panel.querySelector(GROUP);
        const entries = group.querySelector('.bio-properties-panel-group-entries');

        if (!entries.classList.contains('open')) {
          group.querySelector('.bio-properties-panel-group-header').click();
        }

        await waitFor(() => entries.classList.contains('open'));

        const add = [ ...group.querySelectorAll('button') ].find(
          (button) => button.textContent.includes('Add annotation')
        );

        add.click();

        await waitFor(() => controlByLabel(group, 'Terminology'));

        setValue(controlByLabel(group, 'Terminology'), PROVIDER.id, 'change');

        await waitFor(() => controlByLabel(group, 'Search'));
      },

      async failSearch(host, error) {
        nextError = error;

        const seen = searches;

        // A new term every time. The extension runs no search for the same term twice.
        setValue(controlByLabel(host.panel.querySelector(GROUP), 'Search'), `synthetic term ${seen + 1}`, 'input');

        await waitFor(() => searches > seen, 5000);

        // The rejection reaches the entry in the next task.
        await new Promise((resolve) => setTimeout(resolve, 50));
      },

      async clearSearch(host) {
        setValue(controlByLabel(host.panel.querySelector(GROUP), 'Search'), '', 'input');
      },

      isOpen: (host) => Boolean(form(host)),

      inlineMessage: (error) => searchErrorMessage(error, PROVIDER.displayName, interpolate),

      // The extension does not export `TerminologyRequestError`. A host and
      // the producer read `kind`, `host` and `status` from the thrown value.
      createError: ({ message, ...properties }) => Object.assign(new Error(message), properties)
    };
  });
}
