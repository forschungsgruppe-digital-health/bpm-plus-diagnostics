/**
 * The dmnlint source. It reports lint results as findings of the source
 * `dmnlint`.
 *
 * dmnlint checks the whole DMN model. dmn-js shows that model in several
 * views, each with an editor of its own. The source therefore binds to the
 * manager of dmn-js and not to one view. It lints after an import and after
 * changes in any view.
 *
 * This file imports no bpmn.io package.
 */
import { SERVICE_NAME } from '../core/names.js';
import { isDiagnosticsStore } from '../core/store.js';

import {
  findingsFromReports,
  lintFailedFinding,
  replacePlaceholders,
  reportsFromLintResults
} from '../bpmnlint/findings.js';

import { assertLinterOptions, createLinter } from './linter.js';
import { indexDmnElements, shownElementId } from './model.js';
import { DMNLINT_SOURCE } from './names.js';
import { CHANGE_EVENTS, DESTROY_EVENTS, assertDmnModeler, watchViewers } from './watch.js';

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('../core/store.js').DiagnosticsStore} DiagnosticsStore
 * @typedef {import('../bpmnlint/findings.js').LintFinding} LintFinding
 * @typedef {import('../bpmnlint/findings.js').Translate} Translate
 * @typedef {import('./linter.js').LinterOptions} LinterOptions
 *
 * @typedef {LinterOptions & {
 *   store?: DiagnosticsStore,
 *   translate?: Translate,
 *   debounce?: number
 * }} DmnlintOptions
 *
 * @typedef {Object} DmnlintBinding
 * @property {() => Promise<Readonly<Finding>[]>} lint   lints now
 * @property {() => Readonly<Finding>[]} getFindings   the findings of the last run
 * @property {() => void} unbind   removes the listeners. The findings stay.
 */

/**
 * The default delay between a change and the lint run, in milliseconds.
 */
export const DEFAULT_DEBOUNCE = 300;

/**
 * Bind the dmnlint source to a dmn-js instance.
 *
 * The host passes a ready `linter`, or the `Linter` class with `config` and
 * `resolver`, or `config` and `resolver` alone. In the last case the optional
 * peer `dmnlint` is loaded on demand.
 *
 * With `options.store` the findings go to that store. Use it if the views
 * share one store. Without it the findings go to the service
 * `bpmPlusDiagnostics` of the active view. They follow to every view that
 * becomes active later.
 *
 * A finding names the element that the DRD draws. A report on a rule of a
 * decision table becomes a finding at its decision. `finding.report.id` keeps
 * the reported element.
 *
 * @param {{ on: Function, off: Function, getActiveViewer: Function, getDefinitions: Function }} dmnModeler
 * @param {DmnlintOptions} options
 *
 * @return {DmnlintBinding}
 *
 * @throws {TypeError} if the options describe no linter
 */
export function bindDmnlint(dmnModeler, options) {
  assertDmnModeler(dmnModeler, 'bindDmnlint');

  options = options || {};

  assertLinterOptions(options);

  const { store, translate } = options;

  if (store !== undefined && store !== null && !isDiagnosticsStore(store)) {
    throw new TypeError('"options.store" must be a findings store. Create one with createDiagnosticsStore().');
  }

  const debounce = resolveDebounce(options.debounce);

  /** @type {Readonly<Finding>[] | null} */
  let findings = null;

  // Every run gets a number. A result of an older run is dropped.
  let run = 0;
  let timer = null;
  let linter = null;
  let bound = true;

  // A service of the active view. `null` without a view or without the service.
  const viewService = (name) => {
    const viewer = dmnModeler.getActiveViewer();

    return viewer && typeof viewer.get === 'function' ? viewer.get(name, false) || null : null;
  };

  const getTranslate = () => translate || viewService('translate') || replacePlaceholders;

  const deliver = () => {
    if (findings === null) {
      return;
    }

    const target = store || viewService(SERVICE_NAME);

    if (target) {
      target.set(DMNLINT_SOURCE, findings);
    }
  };

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);

      timer = null;
    }
  };

  const reset = () => {
    cancel();

    run++;

    findings = [];

    deliver();
  };

  const lint = async () => {
    cancel();

    const current = ++run;

    const definitions = dmnModeler.getDefinitions();

    if (!definitions) {

      // After `unbind` the source writes nothing, like in the branches below.
      if (bound) {
        findings = [];

        deliver();
      }

      return [];
    }

    let results;

    try {
      linter = linter || await createLinter(options);

      results = await linter.lint(definitions);
    } catch (error) {
      if (current === run && bound) {
        findings = [ lintFailedFinding(error, { translate: getTranslate(), source: DMNLINT_SOURCE }) ];

        deliver();
      }

      throw error;
    }

    // A newer run, a new diagram or `unbind` came in between.
    if (current === run && bound) {
      const index = indexDmnElements(definitions);

      const entries = reportsFromLintResults(results).map((report) => {
        return { report, elementId: shownElementId(index, definitions, report.id) };
      });

      findings = findingsFromReports(entries, { translate: getTranslate(), source: DMNLINT_SOURCE });

      deliver();
    }

    return findings ? [ ...findings ] : [];
  };

  // The result of a background run is visible as findings. So is a failure.
  const lintNow = () => {
    lint().catch(() => {});
  };

  // No return value. A value would replace the XML that dmn-js parses.
  const onImportStart = () => {
    reset();
  };

  const onImportDone = (event) => {
    if (event && event.error) {
      reset();
    } else {
      lintNow();
    }
  };

  // Every view type has its own service. A view that opens later gets the
  // findings of the last run then. A shared store needs no such step.
  const onViewsChanged = () => {
    if (!store) {
      deliver();
    }
  };

  const onChange = () => {
    cancel();

    timer = setTimeout(() => {
      timer = null;

      lintNow();
    }, debounce);
  };

  const unbind = () => {
    if (!bound) {
      return;
    }

    bound = false;

    cancel();

    run++;

    dmnModeler.off('import.parse.start', onImportStart);
    dmnModeler.off('import.done', onImportDone);
    dmnModeler.off('views.changed', onViewsChanged);

    unwatch();
  };

  // dmn-js destroys its editors together. A late lint run must not write to a
  // store that outlives them.
  const listeners = Object.fromEntries([
    ...CHANGE_EVENTS.map((event) => [ event, onChange ]),
    ...DESTROY_EVENTS.map((event) => [ event, unbind ])
  ]);

  dmnModeler.on('import.parse.start', onImportStart);
  dmnModeler.on('import.done', onImportDone);
  dmnModeler.on('views.changed', onViewsChanged);

  const unwatch = watchViewers(dmnModeler, listeners);

  return {
    lint,
    getFindings: () => (findings ? [ ...findings ] : []),
    unbind
  };
}

function resolveDebounce(debounce) {
  if (debounce === undefined || debounce === null) {
    return DEFAULT_DEBOUNCE;
  }

  if (!Number.isFinite(debounce) || debounce < 0) {
    throw new TypeError('"options.debounce" must be a number of milliseconds that is not negative.');
  }

  return debounce;
}
