# Several extensions in one editor

This library and its three sibling extensions work together in one bpmn-js
editor. This page shows a host with all four packages, the versions it needs
and the known limits.

## The packages

| Package | What it adds |
|---|---|
| [bpmn-extension-medical-terminology](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology) | Annotates BPMN elements with codes of medical terminologies such as SNOMED CT and LOINC. |
| [bpmn-extension-fhir-mapping](https://github.com/forschungsgruppe-digital-health/bpmn-extension-fhir-mapping) | Maps BPMN elements to HL7 FHIR resources. |
| [bpmn-extension-synthea-module](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module) | Models Synthea modules for synthetic patients in BPMN. |
| [bpmn-extension-template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template) | The template that the repositories are made from. Start a new extension there. |

All four packages are public on npm in the scope
`@forschungsgruppe-digital-health`. Keep the tag `@rc`. Without it npm installs
an empty placeholder version.

```bash
npm install \
  @forschungsgruppe-digital-health/bpm-plus-diagnostics@rc \
  @forschungsgruppe-digital-health/bpmn-extension-medical-terminology@rc \
  @forschungsgruppe-digital-health/bpmn-extension-fhir-mapping@rc \
  @forschungsgruppe-digital-health/bpmn-extension-synthea-module@rc \
  bpmn-js-bpmnlint
```

The last line is for the lint of the sample. `bpmn-js-bpmnlint` is an optional
peer, so npm does not install it by itself.

## Lowest versions

Each package names its own lowest peer versions. In a host with all of them
only the highest one counts.

| Peer | Without the Synthea module | With the Synthea module |
|---|---|---|
| `bpmn-js` | 18.9.1 | 18.30.0 |
| `diagram-js` | 15.4.0 | 15.27.0 |
| `bpmn-js-properties-panel` | 5.45.0 | 5.65.4 |
| `@bpmn-io/properties-panel` | 3.35.1 | 3.56.0 |
| `bpmn-js-bpmnlint` | not needed | 0.25.0, only for its lint |

The Synthea module names these versions from the first release after 0.3.0-rc.1
on. Version 0.3.0-rc.1 itself asks for less. Its lint still needs bpmn-js 18.30
and diagram-js 15.27, because bpmn-js-bpmnlint 0.25 asks for them.

## The host

The sample is the file
[`examples/several-extensions/host.js`](../examples/several-extensions/host.js).
It needs a bundler, for example Vite. No test of this repository runs it,
because the three extensions are no dependencies here. It was tried in a new
Vite project with the versions 0.1.0-rc.4 of this library, 1.0.0-rc.5 of
medical terminology, 0.1.0-rc.1 of FHIR mapping and 0.3.0-rc.1 of the Synthea
module. The first run used bpmn-js 18.30.0, diagram-js 15.27.0 and the panel
packages 5.45.0 and 3.35.1, the second run bpmn-js 18.33.1. The properties panel
showed the three groups "Medical terminology", "FHIR mapping" and "Synthea".

<!-- sample: examples/several-extensions/host.js#host -->
```js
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
```

- **Descriptors.** Each package exports its moddle descriptor in its own way.
  The keys are `mt`, `fm` and `synthea`.
- **Marker corner.** The badge `MT` sits on the top right corner of a shape and
  the badge `FM` on the top left corner. With `corner: 'bottom-left'` the
  marker of this library covers neither. See
  [The corner of the marker](canvas-markers.md#the-corner-of-the-marker).
- **Two copies of this library.** The medical terminology extension depends on
  one fixed version of this library and loads its panel adapter. A host that
  installs another version gets a second copy below the extension. The setup
  above ran that way. `npm ls @forschungsgruppe-digital-health/bpm-plus-diagnostics`
  shows the copies.
- **FHIR packages.** With its defaults the FHIR mapping extension downloads
  FHIR packages from a public server on first use. Its
  page [Network and privacy](https://forschungsgruppe-digital-health.github.io/bpmn-extension-fhir-mapping/privacy/#avoid-requests-to-a-third-party)
  says how to avoid that. A failed download shows as an application finding of
  the source `fhir-mapping`.

[Next to other extensions](integration-guide.md#next-to-other-extensions) in
the integration guide lists how each extension reports its problems.

## Known limits

- The Synthea module has no options. It also takes entries out of the palette
  and the replace menu of the editor, for example data objects and pools. See
  [issue 55](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/55) of the Synthea module.
- The lint of the Synthea module checks every diagram as a Synthea diagram. A
  diagram without Synthea data gets errors. See
  [issue 129](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/129).
- Up to version 0.3.0-rc.1 of the Synthea module, a lint finding shows twice
  while its element is selected, once from the source `bpmnlint` and once from
  the source `external`. See [issue 143](https://github.com/forschungsgruppe-digital-health/bpmn-extension-synthea-module/issues/143).
- The overlay of bpmn-js-bpmnlint sits on the top left corner of a shape. On
  an element with a lint result it covers the badge `FM`. See
  [Next to a lint plugin](canvas-markers.md#next-to-a-lint-plugin-k3).
