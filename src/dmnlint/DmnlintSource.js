/**
 * The dmnlint source. It reports lint results as findings of the source
 * `dmnlint`.
 *
 * dmnlint checks the whole DMN model. dmn-js shows that model in several
 * views, each with an editor of its own. The source therefore binds to the
 * manager of dmn-js and not to one view.
 *
 * It has two modes, like the bpmnlint source.
 *
 * - `adopt` takes over the results of the editor plugin dmn-js-dmnlint. It
 *   listens to the event `linting.completed` of the views and never lints
 *   itself.
 * - `standalone` runs a linter of the host after an import and after changes
 *   in any view.
 *
 * This file imports no bpmn.io package.
 */
import { SERVICE_NAME } from '../core/names.js';
import { safeTranslate } from '../core/safe-translate.js';
import { isDiagnosticsStore } from '../core/store.js';

import {
  findingsFromReports,
  lintFailedFinding,
  reportsFromLintResults
} from '../bpmnlint/findings.js';

import {
  LINTING_COMPLETED_EVENT,
  LINTING_TOGGLE_EVENT,
  hasLintPlugin,
  reportsFromDmnLintingIssues
} from './adopt.js';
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
 * @typedef {'adopt' | 'standalone'} DmnlintSourceMode
 *
 * @typedef {LinterOptions & {
 *   mode?: DmnlintSourceMode | 'auto',
 *   store?: DiagnosticsStore,
 *   translate?: Translate,
 *   debounce?: number
 * }} DmnlintOptions
 *
 * @typedef {Object} DmnlintBinding
 * @property {() => Promise<Readonly<Finding>[]>} lint   lints now. Only the
 *   mode `standalone` lints.
 * @property {() => Readonly<Finding>[]} getFindings   the findings of the last run
 * @property {() => DmnlintSourceMode | null} getMode   the mode in use. `null`
 *   if the source is idle.
 * @property {() => void} unbind   removes the listeners. The findings stay.
 */

/**
 * The modes that a host can configure.
 */
export const DMNLINT_SOURCE_MODES = Object.freeze([ 'auto', 'adopt', 'standalone' ]);

/**
 * The default delay between a change and the lint run, in milliseconds.
 */
export const DEFAULT_DEBOUNCE = 300;

/**
 * Bind the dmnlint source to a dmn-js instance.
 *
 * The option `mode` selects where the results come from. The default is
 * `auto`.
 *
 * - `adopt`: the results of dmn-js-dmnlint. The source never lints.
 * - `standalone`: the linter of the host. The plugin is ignored.
 * - `auto`: the plugin, as soon as a view with it exists. Until then the
 *   linter of the host, if the options describe one. Without both the source
 *   is idle.
 *
 * For the linter the host passes a ready `linter`, or the `Linter` class with
 * `config` and `resolver`, or `config` and `resolver` alone. In the last case
 * the optional peer `dmnlint` is loaded on demand.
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
 * @param {DmnlintOptions} [options]
 *
 * @return {DmnlintBinding}
 *
 * @throws {TypeError} for an unknown mode, for linter options that describe
 *   no linter and for the mode `standalone` without a linter
 */
export function bindDmnlint(dmnModeler, options) {
  assertDmnModeler(dmnModeler, 'bindDmnlint');

  options = options || {};

  const configured = resolveMode(options.mode);

  // Only the mode `adopt` ignores the linter options. In the mode `auto` a
  // part of a linter is a mistake of the host and not a missing linter.
  const ownLinter = configured === 'standalone' || (configured === 'auto' && namesLinter(options));

  if (ownLinter) {
    assertLinterOptions(options);
  }

  /**
   * The mode in use. `auto` changes to `adopt` once, when a view with the
   * plugin shows up. The model is never linted twice.
   *
   * @type {DmnlintSourceMode | null}
   */
  let mode = configured === 'adopt' ? 'adopt' : ownLinter ? 'standalone' : null;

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

  // The views that imported the current model. A lint run of the plugin can
  // end after the next import started. Its result describes a model that is
  // gone. Such a view counts again after its own `import.done`.
  let current = new WeakSet();

  // A service of the active view. `null` without a view or without the service.
  const viewService = (name) => {
    const viewer = dmnModeler.getActiveViewer();

    return viewer && typeof viewer.get === 'function' ? viewer.get(name, false) || null : null;
  };

  const getTranslate = () => safeTranslate(translate || viewService('translate'));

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

    // An idle source holds nothing and writes nothing.
    if (mode === null && findings === null) {
      return;
    }

    findings = [];

    deliver();
  };

  const lint = async () => {
    if (mode !== 'standalone') {
      return findings ? [ ...findings ] : [];
    }

    cancel();

    const started = ++run;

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
      if (started === run && bound) {
        findings = [ lintFailedFinding(error, { translate: getTranslate(), source: DMNLINT_SOURCE }) ];

        deliver();
      }

      throw error;
    }

    // A newer run, a new diagram, the plugin or `unbind` came in between.
    if (started === run && bound) {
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
    current = new WeakSet();

    reset();
  };

  const onImportDone = (event) => {
    if (event && event.error) {
      reset();
    } else if (mode === 'standalone') {
      lintNow();
    }
  };

  // The mode `auto` adopts once a view runs the plugin. The findings of the
  // own linter go. The plugin reports from now on.
  const onViewer = (viewer) => {
    current.add(viewer);

    if (configured === 'auto' && mode !== 'adopt' && hasLintPlugin(viewer)) {
      mode = 'adopt';

      reset();
    }
  };

  // A view of dmn-js imported the model. The DRD does that every time it opens.
  const onViewImportDone = (event, viewer) => {
    current.add(viewer);
  };

  // dmn-js-dmnlint lints only while the DRD is open and its overlays are on.
  const onLintingCompleted = (event, viewer) => {
    if (!bound || mode !== 'adopt' || !current.has(viewer)) {
      return;
    }

    const issues = event && event.issues;

    if (typeof issues !== 'object' || issues === null) {
      return;
    }

    const definitions = dmnModeler.getDefinitions();

    if (!definitions) {
      return;
    }

    const index = indexDmnElements(definitions);

    const entries = reportsFromDmnLintingIssues(issues).map((report) => {
      return { report, elementId: shownElementId(index, definitions, report.id) };
    });

    findings = findingsFromReports(entries, { translate: getTranslate(), source: DMNLINT_SOURCE });

    deliver();
  };

  // Switched off, the plugin drops its issues and stops linting. It announces
  // no result then. Findings that stay would describe an older model after
  // the next change.
  const onLintingToggle = (event) => {
    if (!bound || mode !== 'adopt' || !event || event.active !== false) {
      return;
    }

    reset();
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

    if (mode !== 'standalone') {
      return;
    }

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
    ...DESTROY_EVENTS.map((event) => [ event, unbind ]),
    [ 'import.done', onViewImportDone ],
    [ LINTING_COMPLETED_EVENT, onLintingCompleted ],
    [ LINTING_TOGGLE_EVENT, onLintingToggle ]
  ]);

  dmnModeler.on('import.parse.start', onImportStart);
  dmnModeler.on('import.done', onImportDone);
  dmnModeler.on('views.changed', onViewsChanged);

  const unwatch = watchViewers(dmnModeler, listeners, onViewer);

  return {
    lint,
    getFindings: () => (findings ? [ ...findings ] : []),
    getMode: () => mode,
    unbind
  };
}

function namesLinter(options) {
  return [ 'linter', 'Linter', 'config', 'resolver' ].some(
    (name) => options[name] !== undefined && options[name] !== null
  );
}

function resolveMode(mode) {
  if (mode === undefined || mode === null) {
    return 'auto';
  }

  if (!DMNLINT_SOURCE_MODES.includes(mode)) {
    throw new TypeError(`"options.mode" must be one of: ${DMNLINT_SOURCE_MODES.join(', ')}.`);
  }

  return mode;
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
