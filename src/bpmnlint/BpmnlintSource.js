/**
 * The bpmnlint source. It reports lint results as findings of the source
 * `bpmnlint`.
 *
 * It has two modes.
 *
 * - `adopt` takes over the results of bpmn-js-bpmnlint. It listens to the
 *   event `linting.completed` and never lints itself.
 * - `standalone` runs a linter of the host after an import and after changes.
 *
 * This file imports no bpmn.io package.
 */
import { CONFIG_KEY, SERVICE_NAME, SOURCES } from '../core/names.js';
import { safeTranslate } from '../core/safe-translate.js';

import {
  findingsFromReports,
  lintFailedFinding,
  reportsFromLintResults,
  reportsFromLintingIssues
} from './findings.js';

import { assertLinterOptions, createLinter, hasLinterOptions } from './linter.js';

/**
 * @typedef {import('./findings.js').LintFinding} LintFinding
 * @typedef {import('./linter.js').LinterOptions} LinterOptions
 *
 * @typedef {'adopt' | 'standalone'} BpmnlintSourceMode
 *
 * @typedef {LinterOptions & {
 *   mode?: BpmnlintSourceMode | 'auto',
 *   debounce?: number
 * }} BpmnlintSourceConfig
 */

/**
 * The key of the options below `config.bpmPlusDiagnostics`.
 */
export const BPMNLINT_CONFIG_KEY = 'bpmnlint';

/**
 * The modes that a host can configure.
 */
export const BPMNLINT_SOURCE_MODES = Object.freeze([ 'auto', 'adopt', 'standalone' ]);

/**
 * The default delay between a change and the lint run, in milliseconds.
 */
export const DEFAULT_DEBOUNCE = 300;

const LINTING_SERVICE = 'linting';
const LINTING_COMPLETED = 'linting.completed';

export default class BpmnlintSource {

  /**
   * @param {{ get: (name: string, strict?: boolean) => any }} injector
   * @param {{ on: Function }} eventBus
   * @param {{ set: Function, clear: Function, getBySource: Function }} bpmPlusDiagnostics
   * @param {Object} [config]   the diagram options. The source reads `config.bpmPlusDiagnostics.bpmnlint`.
   */
  constructor(injector, eventBus, bpmPlusDiagnostics, config) {
    const options = (config && config[CONFIG_KEY] && config[CONFIG_KEY][BPMNLINT_CONFIG_KEY]) || {};

    this._injector = injector;
    this._diagnostics = bpmPlusDiagnostics;
    this._options = options;
    this._translate = safeTranslate(injector.get('translate', false));

    /** @type {BpmnlintSourceMode | null} */
    this._mode = resolveMode(options, injector);

    this._debounce = resolveDebounce(options.debounce);

    // Every run gets a number. A result of an older run is dropped.
    this._run = 0;
    this._timer = null;
    this._linter = null;

    if (this._mode === 'adopt') {
      this._adopt(eventBus);
    }

    if (this._mode === 'standalone') {
      this._standalone(eventBus);
    }
  }

  /**
   * The mode in use. `auto` is resolved when the diagram is created.
   *
   * @return {BpmnlintSourceMode | null} `null` if the source is idle. That is
   *   the case in the mode `auto` without bpmn-js-bpmnlint and without a linter.
   */
  getMode() {
    return this._mode;
  }

  /**
   * The findings that the source holds right now.
   *
   * @return {Readonly<LintFinding>[]}
   */
  getFindings() {
    return this._diagnostics.getBySource(SOURCES.BPMNLINT);
  }

  /**
   * Lint the diagram now and report the findings. A pending debounced run is
   * dropped.
   *
   * Only the mode `standalone` lints. In every other mode the call changes
   * nothing and resolves with the current findings.
   *
   * @return {Promise<Readonly<LintFinding>[]>} the findings of the source after
   *   the run. Rejects if the linter fails. The failure is then reported as a
   *   finding with the key `bpmnlint:failed`.
   */
  async lint() {
    if (this._mode !== 'standalone') {
      return this.getFindings();
    }

    this._cancel();

    const run = ++this._run;

    const bpmnjs = this._injector.get('bpmnjs', false);
    const definitions = bpmnjs && typeof bpmnjs.getDefinitions === 'function' && bpmnjs.getDefinitions();

    if (!definitions) {
      this._diagnostics.clear(SOURCES.BPMNLINT);

      return [];
    }

    let results;

    try {
      const linter = this._linter || (this._linter = await createLinter(this._options));

      results = await linter.lint(definitions);
    } catch (error) {
      if (run === this._run) {
        this._diagnostics.set(SOURCES.BPMNLINT, [ lintFailedFinding(error, { translate: this._translate }) ]);
      }

      throw error;
    }

    // A newer run or a new diagram came in between.
    if (run === this._run) {
      const entries = reportsFromLintResults(results).map((report) => {
        return { report, elementId: this._findElementId(report.id) };
      });

      this._diagnostics.set(SOURCES.BPMNLINT, findingsFromReports(entries, { translate: this._translate }));
    }

    return this.getFindings();
  }

  _adopt(eventBus) {

    // bpmn-js-bpmnlint lints asynchronously and keeps linting the definitions
    // of a cleared diagram. A run that it started before `diagram.clear` still
    // ends in `linting.completed`. Such a result describes a diagram that is
    // gone. It is dropped until the next import.
    let cleared = false;

    eventBus.on(LINTING_COMPLETED, (event) => {
      if (cleared) {
        return;
      }

      const entries = reportsFromLintingIssues(event && event.issues);

      this._diagnostics.set(SOURCES.BPMNLINT, findingsFromReports(entries, { translate: this._translate }));
    });

    // bpmn-js-bpmnlint drops its issues here too. It fires no event for that.
    eventBus.on('diagram.clear', () => {
      cleared = true;

      this._diagnostics.clear(SOURCES.BPMNLINT);
    });

    // The plugin lints after every import. It drops older runs of its own then.
    eventBus.on('import.done', () => {
      cleared = false;
    });
  }

  _standalone(eventBus) {

    // The result of a background run is visible as findings. So is a failure.
    const lintNow = () => {
      this.lint().catch(() => {});
    };

    eventBus.on('import.done', (event) => {
      if (event && event.error) {
        this._reset();
      } else {
        lintNow();
      }
    });

    eventBus.on('commandStack.changed', () => {
      this._cancel();

      this._timer = setTimeout(() => {
        this._timer = null;

        lintNow();
      }, this._debounce);
    });

    eventBus.on('diagram.clear', () => {
      this._reset();
    });

    // The core service drops the findings of a destroyed diagram itself.
    eventBus.on('diagram.destroy', () => {
      this._cancel();

      this._run++;
    });
  }

  _reset() {
    this._cancel();

    this._run++;

    this._diagnostics.clear(SOURCES.BPMNLINT);
  }

  _cancel() {
    if (this._timer !== null) {
      clearTimeout(this._timer);

      this._timer = null;
    }
  }

  /**
   * Find the element that shows a report. The rules match those of
   * bpmn-js-bpmnlint, so both modes yield the same scopes.
   *
   * @param {string} [id]   the element that the rule reported
   *
   * @return {string | null} `null` for a report without an element
   */
  _findElementId(id) {
    if (typeof id !== 'string' || !id) {
      return null;
    }

    const elementRegistry = this._injector.get('elementRegistry', false);

    if (!elementRegistry) {
      return id;
    }

    if (elementRegistry.get(id)) {
      return id;
    }

    // A process without a shape is shown at the participant that refers to it.
    const participant = elementRegistry.filter((element) => {
      const processRef = element.businessObject && element.businessObject.processRef;

      return Boolean(processRef) && processRef.id === id;
    })[0];

    if (participant) {
      return participant.id;
    }

    // Everything else without a shape is shown at the root element.
    const canvas = this._injector.get('canvas', false);
    const root = canvas && canvas.getRootElement();

    return (root && root.id) || id;
  }
}

BpmnlintSource.$inject = [ 'injector', 'eventBus', SERVICE_NAME, 'config' ];

function resolveMode(options, injector) {
  const mode = options.mode === undefined || options.mode === null ? 'auto' : options.mode;

  if (!BPMNLINT_SOURCE_MODES.includes(mode)) {
    throw new TypeError(
      `"config.${CONFIG_KEY}.${BPMNLINT_CONFIG_KEY}.mode" must be one of: ${BPMNLINT_SOURCE_MODES.join(', ')}.`
    );
  }

  // The lookup is not strict. It returns nothing in a host without bpmn-js-bpmnlint.
  const linting = injector.get(LINTING_SERVICE, false);

  if (mode === 'adopt') {
    if (!linting) {
      throw new TypeError(
        'The mode "adopt" needs the service "linting" of bpmn-js-bpmnlint. Add that module or use another mode.'
      );
    }

    return 'adopt';
  }

  if (mode === 'standalone') {
    assertLinterOptions(options);

    return 'standalone';
  }

  // `@camunda/linting` registers a service `linting` too. It has no `lint`
  // method and fires no `linting.completed`.
  if (linting && typeof linting.lint === 'function') {
    return 'adopt';
  }

  if (hasLinterOptions(options)) {
    assertLinterOptions(options);

    return 'standalone';
  }

  return null;
}

function resolveDebounce(debounce) {
  if (debounce === undefined || debounce === null) {
    return DEFAULT_DEBOUNCE;
  }

  if (!Number.isFinite(debounce) || debounce < 0) {
    throw new TypeError(
      `"config.${CONFIG_KEY}.${BPMNLINT_CONFIG_KEY}.debounce" must be a number of milliseconds that is not negative.`
    );
  }

  return debounce;
}
