// Synthetic lint rules and diagrams for the tests of the bpmnlint source.
//
// The rules are not real bpmnlint rules. They only produce every kind of
// report that the source must handle.

/** The message of the rule `bpd-unchecked`. */
export const UNCHECKED_MESSAGE = 'Synthetic rule: the name must start with "Checked"';

/** The message of the rule `bpd-process`. */
export const PROCESS_MESSAGE = 'Synthetic rule: reported on the process';

/** The message of the error that the rule `bpd-broken` throws. */
export const BROKEN_MESSAGE = 'Synthetic rule failure';

const rules = {

  // Reports every task whose name does not start with "Checked". The report
  // carries a path and an entry of the properties panel.
  'bpd-unchecked': () => ({
    check(node, reporter) {
      if (node.$type === 'bpmn:Task' && !(node.name || '').startsWith('Checked')) {
        reporter.report(node.id, UNCHECKED_MESSAGE, {
          path: [ 'name' ],
          propertiesPanel: { entryIds: [ 'name' ] }
        });
      }
    }
  }),

  // Reports the process. In a collaboration the process has no shape.
  'bpd-process': () => ({
    check(node, reporter) {
      if (node.$type === 'bpmn:Process') {
        reporter.report(node.id, PROCESS_MESSAGE);
      }
    }
  }),

  // Reports every end event as a hint.
  'bpd-hint': () => ({
    check(node, reporter) {
      if (node.$type === 'bpmn:EndEvent') {
        reporter.report(node.id, 'Synthetic rule: a hint for the end event');
      }
    }
  }),

  // Throws. The linter turns that into a `rule-error` report.
  'bpd-broken': () => ({
    check(node) {
      if (node.$type === 'bpmn:Definitions') {
        throw new Error(BROKEN_MESSAGE);
      }
    }
  })
};

/**
 * A bpmnlint resolver for the synthetic rules.
 */
export const lintResolver = {
  resolveRule(pkg, ruleName) {
    const rule = rules[ruleName];

    if (!rule) {
      throw new Error(`unknown synthetic rule <${ruleName}>`);
    }

    return rule;
  },

  resolveConfig(pkg, configName) {
    throw new Error(`no synthetic config <${configName}>`);
  }
};

/**
 * A bpmnlint configuration that turns on all synthetic rules.
 */
export const lintConfig = {
  rules: {
    'bpd-unchecked': 'error',
    'bpd-process': 'warn',
    'bpd-hint': 'info',
    'bpd-broken': 'error'
  }
};

/**
 * A synthetic collaboration. The process has no shape of its own.
 */
export const collaborationBpmn = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" id="Definitions_Collaboration" targetNamespace="http://example.test/bpd/synthetic">
  <bpmn:collaboration id="Collaboration_Synthetic">
    <bpmn:participant id="Participant_1" name="Synthetic participant" processRef="Process_Pool" />
  </bpmn:collaboration>
  <bpmn:process id="Process_Pool" isExecutable="false">
    <bpmn:task id="Task_Pool" name="Synthetic task" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Collaboration_Synthetic">
      <bpmndi:BPMNShape id="Participant_1_di" bpmnElement="Participant_1" isHorizontal="true">
        <dc:Bounds x="120" y="60" width="400" height="200" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_Pool_di" bpmnElement="Task_Pool">
        <dc:Bounds x="220" y="120" width="100" height="80" />
      </bpmndi:BPMNShape>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
