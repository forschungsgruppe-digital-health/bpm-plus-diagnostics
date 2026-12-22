// A lint rule that names the property it checked, and a properties provider
// that maps the property to its panel entry.
//
// docs/migration-guide.md shows this file.
// test/browser/docs-samples/migration.test.js runs it.

// #region rule
/**
 * A bpmnlint rule. Its report names the property and the panel entry.
 */
export function taskRequiresName() {
  return {
    check(node, reporter) {
      if (node.$type === 'bpmn:Task' && !node.name) {
        reporter.report(node.id, 'A task requires a name', {

          // The path from the reported element to the property.
          path: [ 'name' ],

          // The entry of the property. This works with every panel version.
          propertiesPanel: { entryIds: [ 'name' ] }
        });
      }
    }
  };
}
// #endregion

// #region path-only
/**
 * The same rule with a path only. The provider below resolves the entry.
 */
export function taskRequiresNamePathOnly() {
  return {
    check(node, reporter) {
      if (node.$type === 'bpmn:Task' && !node.name) {
        reporter.report(node.id, 'A task requires a name', [ 'name' ]);
      }
    }
  };
}
// #endregion

// #region provider
/**
 * A properties provider of the extension. bpmn-js-properties-panel 5.63.0 or
 * later asks every provider for the entry of a path.
 */
export class SamplePropertiesProvider {

  constructor(propertiesPanel) {
    propertiesPanel.registerProvider(500, this);
  }

  getGroups() {
    return (groups) => groups;
  }

  getEntryId(element, path) {
    return path.length === 1 && path[0] === 'name' ? 'name' : null;
  }
}

SamplePropertiesProvider.$inject = [ 'propertiesPanel' ];
// #endregion
