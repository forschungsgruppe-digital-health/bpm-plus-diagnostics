/**
 * Adoption of the results of the editor plugin dmn-js-dmnlint (issue #45).
 *
 * The plugin is never imported. It is found by its behaviour. The names below
 * are the names of the plugin, not names of this library. They were read in
 * `dist/index.esm.js` of dmn-js-dmnlint 0.2.0 and 0.1.1.
 *
 * - The module `DrdLinting` belongs to the DRD view. It registers the services
 *   `linting` and `drdLinting`.
 * - `linting` holds the dmnlint configuration. It has `lint(definitions)`.
 * - `drdLinting` draws the overlays. It has `isActive()` and `toggle()`. It
 *   lints only while it is active. It fires `linting.completed` with
 *   `{ issues }` on the event bus of the DRD.
 * - `toggle()` fires `linting.toggle` with `{ active }`. Switched off, the
 *   plugin drops its issues and fires no `linting.completed`.
 *
 * Pure functions. This file imports no bpmn.io package.
 */

/**
 * @typedef {import('../bpmnlint/findings.js').LintReport} LintReport
 */

/**
 * The service of the plugin that lints. bpmn-js-bpmnlint uses the same name.
 */
export const LINTING_SERVICE = 'linting';

/**
 * The event that announces the results of the plugin.
 */
export const LINTING_COMPLETED_EVENT = 'linting.completed';

/**
 * The event that tells whether the plugin is switched on.
 */
export const LINTING_TOGGLE_EVENT = 'linting.toggle';

const RULE_ERROR = 'rule-error';

/**
 * Tell whether an editor of dmn-js runs a lint plugin that the mode `auto`
 * adopts. The rule is the one of the bpmnlint source: a service `linting`
 * with a `lint` method.
 *
 * @param {{ get?: (name: string, strict?: boolean) => any } | null | undefined} viewer
 *
 * @return {boolean}
 */
export function hasLintPlugin(viewer) {
  if (!viewer || typeof viewer.get !== 'function') {
    return false;
  }

  const linting = viewer.get(LINTING_SERVICE, false);

  return Boolean(linting) && typeof linting.lint === 'function';
}

/**
 * Flatten the `issues` of the event `linting.completed` of dmn-js-dmnlint.
 *
 * The plugin groups the reports by the element that the rule reported. It
 * adds the name of the rule as `rule`. It files a failed rule under the root
 * element of the DRD, although the rule reported no element.
 *
 * This function undoes that. It returns a copy of every report with the `id`
 * that the rule reported. The result has the shape of
 * `reportsFromLintResults`, so both modes yield the same findings.
 *
 * @param {Record<string, Object[]> | null | undefined} issues
 *
 * @return {LintReport[]}
 */
export function reportsFromDmnLintingIssues(issues) {
  const reports = [];

  for (const group of Object.keys(issues || {})) {
    const list = Array.isArray(issues[group]) ? issues[group] : [];

    for (const issue of list) {
      if (typeof issue !== 'object' || issue === null) {
        continue;
      }

      const report = { ...issue };

      if (report.category === RULE_ERROR || typeof report.id !== 'string' || !report.id) {
        delete report.id;
      }

      reports.push(report);
    }
  }

  return reports;
}
