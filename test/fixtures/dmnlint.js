// Synthetic lint rules for the tests of the dmnlint source.
//
// The rules are not real dmnlint rules. They only produce every kind of
// report that the source must handle. They use the two-argument form of
// `reporter.report`, so they also run in dmnlint 0.2.0.

/** The message of the rule `bpd-unchecked`. */
export const UNCHECKED_MESSAGE = 'Synthetic rule: the name must start with "Checked"';

/** The message of the rule `bpd-empty-entry`. */
export const EMPTY_ENTRY_MESSAGE = 'Synthetic rule: the input entry is empty';

/** The message of the rule `bpd-literal`. */
export const LITERAL_MESSAGE = 'Synthetic rule: a hint for the literal expression';

/** The message of the rule `bpd-definitions`. */
export const DEFINITIONS_MESSAGE = 'Synthetic rule: reported on the definitions';

/** The message of the error that the rule `bpd-broken` throws. */
export const BROKEN_MESSAGE = 'Synthetic rule failure';

const rules = {

  // Reports every decision whose name does not start with "Checked".
  'bpd-unchecked': () => ({
    check(node, reporter) {
      if (node.$type === 'dmn:Decision' && !(node.name || '').startsWith('Checked')) {
        reporter.report(node.id, UNCHECKED_MESSAGE);
      }
    }
  }),

  // Reports every empty input entry of a decision table. The DRD has no
  // shape for it.
  'bpd-empty-entry': () => ({
    check(node, reporter) {
      if (node.$type === 'dmn:UnaryTests' && node.$parent && node.$parent.$type === 'dmn:DecisionRule' && !node.text) {
        reporter.report(node.id, EMPTY_ENTRY_MESSAGE);
      }
    }
  }),

  // Reports the literal expression of a decision.
  'bpd-literal': () => ({
    check(node, reporter) {
      if (node.$type === 'dmn:LiteralExpression' && node.$parent && node.$parent.$type === 'dmn:Decision') {
        reporter.report(node.id, LITERAL_MESSAGE);
      }
    }
  }),

  // Reports the definitions, the root of the DRD.
  'bpd-definitions': () => ({
    check(node, reporter) {
      if (node.$type === 'dmn:Definitions') {
        reporter.report(node.id, DEFINITIONS_MESSAGE);
      }
    }
  }),

  // Throws. dmnlint 2 turns that into a `rule-error` report. Older versions
  // report an error without an element.
  'bpd-broken': () => ({
    check(node) {
      if (node.$type === 'dmn:Definitions') {
        throw new Error(BROKEN_MESSAGE);
      }
    }
  })
};

/**
 * A dmnlint resolver for the synthetic rules.
 */
export const dmnlintResolver = {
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
 * A dmnlint configuration with the synthetic rules that report elements.
 */
export const dmnlintConfig = {
  rules: {
    'bpd-unchecked': 'error',
    'bpd-empty-entry': 'warn',
    'bpd-literal': 'warn'
  }
};

/**
 * A dmnlint configuration that turns on all synthetic rules.
 */
export const dmnlintFullConfig = {
  rules: {
    ...dmnlintConfig.rules,
    'bpd-definitions': 'warn',
    'bpd-broken': 'error'
  }
};
