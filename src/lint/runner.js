/**
 * The lint runs of a source with a linter of the host.
 *
 * Both lint sources follow the same rules.
 *
 * - A change starts a run after a delay. A burst of changes starts one run.
 * - The latest run wins. The result of an older run is dropped.
 * - A linter that fails yields one finding. The caller of `lint` gets the
 *   error as well.
 * - Every run asks for a linter of its own. A linter keeps its rules, and a rule
 *   may keep a state. The rule `no-duplicate-sequence-flows` of bpmnlint
 *   remembers every flow. With a kept linter the second run would report each
 *   flow as a duplicate.
 *
 * Internal. `src/lint` belongs to the lint sources. No subpath export names
 * it. This file knows no editor and no findings store. It imports no bpmn.io
 * package.
 */

/**
 * @typedef {import('../core/contract.js').Finding} Finding
 * @typedef {import('./linter.js').LinterLike} LinterLike
 *
 * @typedef {Object} LintRunnerOptions
 * @property {() => Object | null | undefined | false} getRoot   the model to lint. Nothing if no model is loaded.
 * @property {() => LinterLike | Promise<LinterLike>} createLinter   called once per run
 * @property {(results: Record<string, Object[]>, root: Object) => Finding[]} toFindings
 * @property {(error: unknown) => Finding} toFailure   the finding for a linter that failed
 * @property {(findings: Finding[]) => void} publish   replaces the findings of the source
 * @property {() => Readonly<Finding>[]} getFindings   the findings that the source holds right now
 * @property {number} debounce   the delay between a change and its run, in milliseconds
 *
 * @typedef {Object} LintRunner
 * @property {() => Promise<Readonly<Finding>[]>} lint   lints now. A scheduled
 *   run is dropped. Resolves with the findings of the source at the end of the
 *   run, or with an empty list if there was no model to lint. Rejects if the
 *   linter fails.
 * @property {() => void} lintInBackground   lints now. A failure shows as a finding only.
 * @property {() => void} schedule   lints after the delay. A new call starts the delay again.
 * @property {() => void} reset   drops every run and publishes an empty list
 * @property {() => void} stop   drops every run. The runner publishes nothing any more.
 */

/**
 * The default delay between a change and the lint run, in milliseconds.
 */
export const DEFAULT_DEBOUNCE = 300;

/**
 * Check the option `debounce` of a lint source.
 *
 * @param {number | null | undefined} debounce
 * @param {string} path   the name of the option, for the message
 *
 * @return {number} the default for a missing value
 *
 * @throws {TypeError} for any other value than a number that is not negative
 */
export function resolveDebounce(debounce, path) {
  if (debounce === undefined || debounce === null) {
    return DEFAULT_DEBOUNCE;
  }

  if (!Number.isFinite(debounce) || debounce < 0) {
    throw new TypeError(`"${path}" must be a number of milliseconds that is not negative.`);
  }

  return debounce;
}

/**
 * Create the runner of one lint source.
 *
 * @param {LintRunnerOptions} options
 *
 * @return {LintRunner}
 */
export function createLintRunner({ getRoot, createLinter, toFindings, toFailure, publish, getFindings, debounce }) {

  // Every run gets a number. A result of an older run is dropped.
  let run = 0;
  let timer = null;
  let stopped = false;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);

      timer = null;
    }
  };

  const lint = async () => {
    cancel();

    const started = ++run;

    // A newer run, a reset or a stop came in between.
    const isCurrent = () => started === run && !stopped;

    const root = getRoot();

    if (!root) {
      if (isCurrent()) {
        publish([]);
      }

      return [];
    }

    let results;

    try {
      const linter = await createLinter();

      results = await linter.lint(root);
    } catch (error) {
      if (isCurrent()) {
        publish([ toFailure(error) ]);
      }

      throw error;
    }

    if (isCurrent()) {
      publish(toFindings(results, root));
    }

    // Read here and not by the caller. A newer run can end before the caller
    // goes on.
    return getFindings();
  };

  // The result of a background run is visible as findings. So is a failure.
  const lintInBackground = () => {
    lint().catch(() => {});
  };

  return {
    lint,
    lintInBackground,

    schedule() {
      cancel();

      if (stopped) {
        return;
      }

      timer = setTimeout(() => {
        timer = null;

        lintInBackground();
      }, debounce);
    },

    reset() {
      cancel();

      run++;

      if (!stopped) {
        publish([]);
      }
    },

    stop() {
      cancel();

      stopped = true;
    }
  };
}
