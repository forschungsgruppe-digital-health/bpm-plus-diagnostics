// Synthetic lint rules of the demo. They are not rules of bpmnlint or dmnlint.
//
// The demo runs the real linters with these rules. A resolver object replaces
// a packed configuration, so the demo needs no bundler plugin.
import { ANNOTATION_ID, CODING, ENTRIES } from './data.js';

/** The message of the rule `demo-annotation-requires-id`. */
export const REQUIRES_ID_MESSAGE = 'demo:coding requires a non-empty "demo:annotationId" (synthetic rule)';

/** The message of the rule `demo-empty-input-entry`. */
export const EMPTY_ENTRY_MESSAGE = 'The input entry is empty (synthetic rule)';

// Reports an element with a coding and without an annotation ID. The report
// names the entry of the properties panel that fixes it.
function annotationRequiresId(type) {
  return () => ({
    check(node, reporter) {
      if (node.$type !== type || !node.get(CODING) || node.get(ANNOTATION_ID)) {
        return;
      }

      reporter.report(node.id, REQUIRES_ID_MESSAGE, {
        propertiesPanel: { entryIds: [ ENTRIES.ANNOTATION_ID ] }
      });
    }
  });
}

// Reports every empty input entry of a decision table. The DRD has no shape
// for it. The findings list opens the decision table instead.
function emptyInputEntry() {
  return {
    check(node, reporter) {
      const isInputEntry = node.$type === 'dmn:UnaryTests'
        && node.$parent && node.$parent.$type === 'dmn:DecisionRule';

      if (isInputEntry && !node.text) {
        reporter.report(node.id, EMPTY_ENTRY_MESSAGE);
      }
    }
  };
}

function createResolver(rules) {
  return {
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
}

/** The bpmnlint setup of the BPMN tab. */
export const bpmnLint = {
  config: { rules: { 'demo-annotation-requires-id': 'error' } },
  resolver: createResolver({ 'demo-annotation-requires-id': annotationRequiresId('bpmn:Task') })
};

/** The dmnlint setup of the DMN tab. */
export const dmnLint = {
  config: { rules: { 'demo-annotation-requires-id': 'error', 'demo-empty-input-entry': 'warn' } },
  resolver: createResolver({
    'demo-annotation-requires-id': annotationRequiresId('dmn:Decision'),
    'demo-empty-input-entry': emptyInputEntry
  })
};
