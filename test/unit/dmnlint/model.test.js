// Lookups in the DMN model, against the real moddle tree of dmn-js.
import { beforeAll, describe, expect, it } from 'vitest';

import {
  findNavigationTarget,
  indexDmnElements,
  isDrdElement,
  sameView,
  shownElementId
} from '../../../src/dmnlint/index.js';

import { bootstrapDmnModeler, simpleDmn } from '../../helpers/index.js';

let definitions;
let views;
let index;

// Loading dmn-js takes seconds on a busy machine.
beforeAll(async () => {
  const { modeler, destroy } = await bootstrapDmnModeler({ xml: simpleDmn });

  definitions = modeler.getDefinitions();
  views = modeler.getViews();
  index = indexDmnElements(definitions);

  destroy();
}, 60000);

function finding(scope, report) {
  return { key: 'k', source: 's', severity: 'error', scope, message: 'm', ...(report ? { report } : {}) };
}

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

describe('findNavigationTarget', () => {

  const typeOf = (target) => target && [ target.view.type, target.view.id, target.elementId ];

  it('opens the DRD for an element that the DRD draws', () => {
    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'Decision_Table' }), index, views)))
      .toEqual([ 'drd', 'Definitions_Synthetic', 'Decision_Table' ]);

    expect(typeOf(findNavigationTarget(
      finding({ type: 'entry', elementId: 'InputData_1', entryId: 'name' }), index, views
    ))).toEqual([ 'drd', 'Definitions_Synthetic', 'InputData_1' ]);

    expect(typeOf(findNavigationTarget(
      finding({ type: 'element', elementId: 'InformationRequirement_1' }), index, views
    ))).toEqual([ 'drd', 'Definitions_Synthetic', 'InformationRequirement_1' ]);
  });

  it('opens the view of the decision for a part of it', () => {
    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'Rule_1' }), index, views)))
      .toEqual([ 'decisionTable', 'Decision_Table', null ]);

    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'LiteralExpression_1' }), index, views)))
      .toEqual([ 'literalExpression', 'Decision_Literal', null ]);
  });

  it('prefers the element that a lint rule reported', () => {
    const lintFinding = finding({ type: 'element', elementId: 'Decision_Table' }, { id: 'InputEntry_2' });

    expect(typeOf(findNavigationTarget(lintFinding, index, views))).toEqual([ 'decisionTable', 'Decision_Table', null ]);

    // An unknown report id falls back to the scope.
    const stale = finding({ type: 'element', elementId: 'Decision_Table' }, { id: 'Gone_1' });

    expect(typeOf(findNavigationTarget(stale, index, views))).toEqual([ 'drd', 'Definitions_Synthetic', 'Decision_Table' ]);
  });

  it('opens the DRD for the diagram and for the definitions', () => {
    expect(typeOf(findNavigationTarget(finding({ type: 'diagram' }), index, views)))
      .toEqual([ 'drd', 'Definitions_Synthetic', null ]);

    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'Definitions_Synthetic' }), index, views)))
      .toEqual([ 'drd', 'Definitions_Synthetic', null ]);
  });

  it('selects the DRG element in the DRD if it has no view of its own', () => {
    const withoutTable = views.filter((view) => view.type !== 'decisionTable');

    expect(typeOf(findNavigationTarget(finding({ type: 'element', elementId: 'Rule_1' }), index, withoutTable)))
      .toEqual([ 'drd', 'Definitions_Synthetic', 'Decision_Table' ]);
  });

  it('has no target for the application, for unknown elements and without views', () => {
    expect(findNavigationTarget(finding({ type: 'application' }), index, views)).toBeNull();
    expect(findNavigationTarget(finding({ type: 'element', elementId: 'Unknown_1' }), index, views)).toBeNull();
    expect(findNavigationTarget(finding({ type: 'diagram' }), index, [])).toBeNull();
    expect(findNavigationTarget(finding({ type: 'element', elementId: 'Decision_Table' }), index, null)).toBeNull();
    expect(findNavigationTarget(null, index, views)).toBeNull();
  });
});

describe('sameView', () => {

  it('compares the type and the element', () => {
    const [ drd, table ] = [ views.find((view) => view.type === 'drd'), views.find((view) => view.type === 'decisionTable') ];

    expect(sameView(table, { ...table })).toBe(true);
    expect(sameView(table, drd)).toBe(false);
    expect(sameView(table, null)).toBe(false);
    expect(sameView(undefined, undefined)).toBe(false);
  });
});
