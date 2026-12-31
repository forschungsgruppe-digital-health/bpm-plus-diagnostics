// One bpmn-js editor with this library and the three sibling extensions.
//
// docs/several-extensions.md shows this file.
//
// The three extensions are no dependencies of this repository, so no test
// here runs the file. Copy it into a project that has the packages which
// docs/several-extensions.md lists. It needs a bundler, for example Vite.

// #region host
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';
import 'bpmn-js-bpmnlint/dist/assets/css/bpmn-js-bpmnlint.css';

import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
import LintModule from 'bpmn-js-bpmnlint';

// This library.
import BpmnlintSourceModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/bpmnlint';
import CanvasModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas';
import FindingsListModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list';
import PanelAdapterModule from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel';

import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/canvas/canvas.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/findings-list/findings-list.css';
import '@forschungsgruppe-digital-health/bpm-plus-diagnostics/properties-panel/properties-panel.css';

// Medical terminology: the key `mt`.
import {
  TerminologyModdleDescriptor,
  TerminologyPropertiesPanelModule,
  createDefaultTerminologyModule
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';
import '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/properties-panel.css';

// FHIR mapping: the key `fm`.
import {
  FhirMappingModdleDescriptor,
  createDefaultFhirMappingModule
} from '@forschungsgruppe-digital-health/bpmn-extension-fhir-mapping/modeler';
import '@forschungsgruppe-digital-health/bpmn-extension-fhir-mapping/properties-panel.css';

// Synthea module: the key `synthea`. The descriptor is the default export of `/model`.
import SyntheaModule from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module';
import syntheaLintConfig from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/lint';
import SyntheaModdleDescriptor from '@forschungsgruppe-digital-health/bpmn-extension-synthea-module/model';

export function createHost({ canvas, panel, findings }) {
  const modeler = new BpmnModeler({
    container: canvas,
    propertiesPanel: { parent: panel },
    additionalModules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      LintModule,

      BpmnlintSourceModule,
      CanvasModule,
      FindingsListModule,
      PanelAdapterModule,

      TerminologyPropertiesPanelModule,
      createDefaultTerminologyModule(),
      createDefaultFhirMappingModule(),
      SyntheaModule
    ],
    moddleExtensions: {
      mt: TerminologyModdleDescriptor,
      fm: FhirMappingModdleDescriptor,
      synthea: SyntheaModdleDescriptor
    },
    linting: { bpmnlint: syntheaLintConfig, active: true },

    // The badges `MT` and `FM` sit on the top corners of a shape. The marker
    // of this library takes the free corner.
    bpmPlusDiagnostics: {
      markers: { corner: 'bottom-left' }
    }
  });

  const list = modeler.get('bpmPlusDiagnosticsFindingsList').mount(findings);

  return { modeler, list };
}
// #endregion
