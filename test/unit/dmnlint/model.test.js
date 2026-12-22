// Lookups in the DMN model, against the real moddle tree of dmn-js.
import { beforeAll, describe, expect, it } from 'vitest';

import { indexDmnElements, isDrdElement, shownElementId } from '../../../src/dmnlint/index.js';

import { bootstrapDmnModeler, simpleDmn } from '../../helpers/index.js';

let definitions;
let index;

// Loading dmn-js takes seconds on a busy machine.
beforeAll(async () => {
  const { modeler, destroy } = await bootstrapDmnModeler({ xml: simpleDmn });

  definitions = modeler.getDefinitions();
  index = indexDmnElements(definitions);

  destroy();
}, 60000);

describe('indexDmnElements', () => {

  it('finds every element by its id, in every depth', () => {
    for (const id of [
      'Definitions_Synthetic', 'Decision_Table', 'InformationRequirement_1', 'DecisionTable_1', 'Input_1',
      'InputExpression_1', 'Rule_2', 'InputEntry_2', 'OutputEntry_2', 'Decision_Literal', 'Variable_1',
      'LiteralExpression_1', 'InputData_1'
    ]) {
      expect(index.get(id), id).toBeDefined();
      expect(index.get(id).element.id).toBe(id);
    }
  });

  it('knows the DRD element and the DRG element of a part', () => {
    const decision = index.get('Decision_Table').element;

    expect(index.get('InputEntry_2')).toMatchObject({ shown: decision, drgElement: decision });
    expect(index.get('Decision_Table')).toMatchObject({ shown: decision, drgElement: decision });

    // A requirement is a child of the decision and a connection in the DRD.
    const requirement = index.get('InformationRequirement_1');

    expect(requirement.shown).toBe(requirement.element);
    expect(requirement.drgElement).toBe(decision);

    expect(index.get('Definitions_Synthetic')).toMatchObject({ shown: null, drgElement: null });
    expect(index.get('Decision_Table_di')).toMatchObject({ shown: null, drgElement: null });
  });

  it('returns an empty index without a model', () => {
    expect(indexDmnElements(null).size).toBe(0);
    expect(indexDmnElements(undefined).size).toBe(0);
  });

  it('tells which elements the DRD draws', () => {
    expect(isDrdElement(index.get('Decision_Table').element)).toBe(true);
    expect(isDrdElement(index.get('InputData_1').element)).toBe(true);
    expect(isDrdElement(index.get('InformationRequirement_1').element)).toBe(true);
    expect(isDrdElement(index.get('Rule_1').element)).toBe(false);
    expect(isDrdElement(definitions)).toBe(false);
    expect(isDrdElement(null)).toBe(false);
  });
});

describe('shownElementId', () => {

  it('maps a reported element to the element that the DRD draws', () => {
    expect(shownElementId(index, definitions, 'Decision_Table')).toBe('Decision_Table');
    expect(shownElementId(index, definitions, 'InputEntry_2')).toBe('Decision_Table');
    expect(shownElementId(index, definitions, 'LiteralExpression_1')).toBe('Decision_Literal');
    expect(shownElementId(index, definitions, 'InformationRequirement_1')).toBe('InformationRequirement_1');
  });

  it('maps everything else to the definitions', () => {
    expect(shownElementId(index, definitions, 'Definitions_Synthetic')).toBe('Definitions_Synthetic');
    expect(shownElementId(index, definitions, 'Decision_Table_di')).toBe('Definitions_Synthetic');
    expect(shownElementId(index, definitions, 'Unknown_1')).toBe('Definitions_Synthetic');
  });

  it('returns null for a report without an element', () => {
    expect(shownElementId(index, definitions, undefined)).toBeNull();
    expect(shownElementId(index, definitions, '')).toBeNull();
  });
});
