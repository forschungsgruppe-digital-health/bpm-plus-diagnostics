// Synthetic demo data. Nothing here describes a real process, a real
// decision, a real code system or a real server.
//
// The codes carry the prefix `DEMO-`. The server is `tx.example.org`, a host
// name that is reserved for examples. Display texts carry the word
// "synthetic".

/** The reserved example host of the synthetic terminology server. */
export const DEMO_HOST = 'tx.example.org';

/** A code that the synthetic check accepts. */
export const ACTIVE_CODE = 'DEMO-001';

/** The code that the synthetic check reports as inactive. */
export const INACTIVE_CODE = 'DEMO-042';

/** The successor that the action of the warning writes. */
export const SUCCESSOR_CODE = 'DEMO-043';

/** The code whose code system version the synthetic check does not know. */
export const OUTDATED_VERSION_CODE = 'DEMO-007';

/** The namespace of the demo attributes. It is not a published namespace. */
export const DEMO_NS = { prefix: 'demo', uri: 'http://example.org/schema/bpd-demo' };

/** The demo attributes, by their qualified names. */
export const ANNOTATION_ID = 'demo:annotationId';
export const CODING = 'demo:coding';

/** The entries of the synthetic properties provider. */
export const ENTRIES = Object.freeze({
  ANNOTATION_ID: 'demo-annotation-id',
  CODING: 'demo-coding',
  SEARCH: 'demo-search'
});

/** The group of the synthetic properties provider. */
export const GROUP_ID = 'demo-terminology';

/** The elements that the scenarios name, per notation. */
export const ELEMENTS = Object.freeze({
  bpmn: { first: 'Task_Staging', second: 'Task_Histology' },
  dmn: { first: 'Decision_Staging', second: 'Decision_Histology' }
});

const properties = [
  { name: 'annotationId', isAttr: true, type: 'String' },
  { name: 'coding', isAttr: true, type: 'String' }
];

function descriptor(name, base) {
  return {
    name,
    prefix: DEMO_NS.prefix,
    uri: DEMO_NS.uri,
    xml: { tagAlias: 'lowerCase' },
    types: [ { name: 'Annotated', extends: [ base ], properties } ]
  };
}

/** The moddle extension of the BPMN tab. It adds the demo attributes to tasks. */
export const bpmnDemoModdle = descriptor('BpdDemoBpmn', 'bpmn:Task');

/** The moddle extension of the DMN tab. It adds the demo attributes to decisions. */
export const dmnDemoModdle = descriptor('BpdDemoDmn', 'dmn:Decision');

/**
 * @typedef {Object} DiagramOptions
 * @property {boolean} [missingId]      the first element has a coding but no annotation ID
 * @property {boolean} [inactiveCode]   the first element carries the inactive code
 * @property {boolean} [outdatedVersion]   the second element carries the code with the unknown version
 * @property {boolean} [unparsable]     the diagram holds content that the import cannot parse
 * @property {boolean} [emptyRule]      DMN only: the decision table holds an empty input entry
 */

function attributes({ missingId, inactiveCode }) {
  const id = missingId ? '' : ' demo:annotationId="staging-1"';

  return `${id} demo:coding="${inactiveCode ? INACTIVE_CODE : ACTIVE_CODE}"`;
}

// The import reports content of a known namespace that it cannot parse.
const UNPARSABLE = '<demo:foo note="synthetic content that the import cannot parse" />';

/**
 * Build the synthetic BPMN diagram.
 *
 * @param {DiagramOptions} [options]
 *
 * @return {string}
 */
export function createBpmnXml(options = {}) {
  const second = options.outdatedVersion ? OUTDATED_VERSION_CODE : 'DEMO-002';

  const extension = options.unparsable
    ? `\n    <bpmn:extensionElements>\n      ${UNPARSABLE}\n    </bpmn:extensionElements>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Synthetic demo diagram. It holds no real process data. -->
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:demo="${DEMO_NS.uri}" id="Definitions_Demo" targetNamespace="http://example.org/bpd-demo/synthetic">
  <bpmn:process id="Process_Demo" name="Synthetic process" isExecutable="false">${extension}
    <bpmn:startEvent id="StartEvent_Demo">
      <bpmn:outgoing>Flow_1</bpmn:outgoing>
    </bpmn:startEvent>
    <bpmn:task id="Task_Staging" name="Record staging (synthetic)"${attributes(options)}>
      <bpmn:incoming>Flow_1</bpmn:incoming>
      <bpmn:outgoing>Flow_2</bpmn:outgoing>
    </bpmn:task>
    <bpmn:task id="Task_Histology" name="Code histology (synthetic)" demo:annotationId="histology-1" demo:coding="${second}">
      <bpmn:incoming>Flow_2</bpmn:incoming>
      <bpmn:outgoing>Flow_3</bpmn:outgoing>
    </bpmn:task>
    <bpmn:endEvent id="EndEvent_Demo">
      <bpmn:incoming>Flow_3</bpmn:incoming>
    </bpmn:endEvent>
    <bpmn:sequenceFlow id="Flow_1" sourceRef="StartEvent_Demo" targetRef="Task_Staging" />
    <bpmn:sequenceFlow id="Flow_2" sourceRef="Task_Staging" targetRef="Task_Histology" />
    <bpmn:sequenceFlow id="Flow_3" sourceRef="Task_Histology" targetRef="EndEvent_Demo" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_Demo">
    <bpmndi:BPMNPlane id="BPMNPlane_Demo" bpmnElement="Process_Demo">
      <bpmndi:BPMNShape id="StartEvent_Demo_di" bpmnElement="StartEvent_Demo">
        <dc:Bounds x="62" y="182" width="36" height="36" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_Staging_di" bpmnElement="Task_Staging">
        <dc:Bounds x="170" y="160" width="150" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_Histology_di" bpmnElement="Task_Histology">
        <dc:Bounds x="400" y="160" width="150" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="EndEvent_Demo_di" bpmnElement="EndEvent_Demo">
        <dc:Bounds x="622" y="182" width="36" height="36" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_1_di" bpmnElement="Flow_1">
        <di:waypoint x="98" y="200" />
        <di:waypoint x="170" y="200" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_2_di" bpmnElement="Flow_2">
        <di:waypoint x="320" y="200" />
        <di:waypoint x="400" y="200" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_3_di" bpmnElement="Flow_3">
        <di:waypoint x="550" y="200" />
        <di:waypoint x="622" y="200" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
}

/**
 * Build the synthetic DMN diagram.
 *
 * @param {DiagramOptions} [options]
 *
 * @return {string}
 */
export function createDmnXml(options = {}) {
  const second = options.outdatedVersion ? OUTDATED_VERSION_CODE : 'DEMO-002';

  const extension = options.unparsable
    ? `\n    <extensionElements>\n      ${UNPARSABLE}\n    </extensionElements>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Synthetic demo diagram. It holds no real decision data. -->
<definitions xmlns="https://www.omg.org/spec/DMN/20191111/MODEL/" xmlns:dmndi="https://www.omg.org/spec/DMN/20191111/DMNDI/" xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/" xmlns:di="http://www.omg.org/spec/DMN/20180521/DI/" xmlns:demo="${DEMO_NS.uri}" id="Definitions_Demo" name="Synthetic DRD" namespace="http://example.org/bpd-demo/synthetic">
  <decision id="Decision_Staging" name="Derive staging (synthetic)"${attributes(options)}>${extension}
    <informationRequirement id="InformationRequirement_1">
      <requiredInput href="#InputData_Demo" />
    </informationRequirement>
    <decisionTable id="DecisionTable_Demo" hitPolicy="FIRST">
      <input id="Input_Demo" label="Synthetic size">
        <inputExpression id="InputExpression_Demo" typeRef="number">
          <text>syntheticSize</text>
        </inputExpression>
      </input>
      <output id="Output_Demo" label="Synthetic stage" name="syntheticStage" typeRef="string" />
      <rule id="Rule_1">
        <inputEntry id="InputEntry_1">
          <text>&lt; 10</text>
        </inputEntry>
        <outputEntry id="OutputEntry_1">
          <text>"synthetic stage A"</text>
        </outputEntry>
      </rule>
      <rule id="Rule_2">
        <inputEntry id="InputEntry_2">
          <text>${options.emptyRule ? '' : '&gt;= 10'}</text>
        </inputEntry>
        <outputEntry id="OutputEntry_2">
          <text>"synthetic stage B"</text>
        </outputEntry>
      </rule>
    </decisionTable>
  </decision>
  <decision id="Decision_Histology" name="Code histology (synthetic)" demo:annotationId="histology-1" demo:coding="${second}">
    <variable id="Variable_Demo" name="syntheticCode" typeRef="string" />
    <literalExpression id="LiteralExpression_Demo">
      <text>"${second}"</text>
    </literalExpression>
  </decision>
  <inputData id="InputData_Demo" name="Synthetic finding" />
  <dmndi:DMNDI>
    <dmndi:DMNDiagram id="DMNDiagram_Demo">
      <dmndi:DMNShape id="Decision_Staging_di" dmnElementRef="Decision_Staging">
        <dc:Bounds x="320" y="100" width="180" height="80" />
      </dmndi:DMNShape>
      <dmndi:DMNShape id="Decision_Histology_di" dmnElementRef="Decision_Histology">
        <dc:Bounds x="600" y="100" width="180" height="80" />
      </dmndi:DMNShape>
      <dmndi:DMNShape id="InputData_Demo_di" dmnElementRef="InputData_Demo">
        <dc:Bounds x="330" y="240" width="125" height="45" />
      </dmndi:DMNShape>
      <dmndi:DMNEdge id="InformationRequirement_1_di" dmnElementRef="InformationRequirement_1">
        <di:waypoint x="392" y="240" />
        <di:waypoint x="392" y="180" />
      </dmndi:DMNEdge>
    </dmndi:DMNDiagram>
  </dmndi:DMNDI>
</definitions>
`;
}
