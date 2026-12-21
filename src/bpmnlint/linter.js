/**
 * Creation of the standalone linter.
 *
 * bpmnlint is an optional peer. This file never imports it statically. It
 * loads it on demand, and only if the host passed neither a linter nor the
 * `Linter` class.
 */

/**
 * @typedef {{ lint: (moddleRoot: Object, config?: Object) => Promise<Record<string, Object[]>> }} LinterLike
 *
 * @typedef {new (options: { config: Object, resolver: Object }) => LinterLike} LinterConstructor
 *
 * @typedef {Object} LinterOptions
 * @property {LinterLike} [linter]   a ready linter, for example `new Linter({ config, resolver })`
 * @property {LinterConstructor} [Linter]   the `Linter` class of bpmnlint
 * @property {Object} [config]   a bpmnlint configuration, for example `{ extends: 'bpmnlint:recommended' }`
 * @property {Object} [resolver]   resolves the rules and configurations, for example a packed config
 */

// The name is not a literal inside `import()`. A bundler therefore does not
// try to resolve the optional peer in a host that does not install it.
const BPMNLINT = 'bpmnlint';

/**
 * Tell whether the options describe a linter.
 *
 * @param {LinterOptions | null | undefined} options
 *
 * @return {boolean}
 */
export function hasLinterOptions(options) {
  return Boolean(options && (options.linter || (options.config && options.resolver)));
}

/**
 * Check the linter options.
 *
 * @param {LinterOptions | null | undefined} options
 *
 * @throws {TypeError} if the options do not describe a linter
 */
export function assertLinterOptions(options) {
  options = options || {};

  if (options.linter !== undefined && options.linter !== null) {
    if (typeof options.linter.lint !== 'function') {
      throw new TypeError('"linter" must be a bpmnlint Linter. It needs a lint() method.');
    }

    return;
  }

  if (options.Linter !== undefined && options.Linter !== null && typeof options.Linter !== 'function') {
    throw new TypeError('"Linter" must be the Linter class of bpmnlint.');
  }

  if (!options.config || !options.resolver) {
    throw new TypeError('The standalone linter needs "linter" or both "config" and "resolver".');
  }
}

/**
 * Create the linter that the options describe.
 *
 * The order is `linter`, then `Linter` with `config` and `resolver`, then the
 * optional peer `bpmnlint` with `config` and `resolver`.
 *
 * @param {LinterOptions} options
 *
 * @return {Promise<LinterLike>} rejects if the options are invalid or if
 *   bpmnlint is needed and cannot be loaded
 */
export async function createLinter(options) {
  assertLinterOptions(options);

  if (options.linter) {
    return options.linter;
  }

  const Linter = options.Linter || await loadLinterClass();

  return new Linter({ config: options.config, resolver: options.resolver });
}

/**
 * Load the `Linter` class of the optional peer bpmnlint.
 *
 * @return {Promise<LinterConstructor>}
 */
export async function loadLinterClass() {
  let namespace;

  try {
    namespace = await import(/* @vite-ignore */ /* webpackIgnore: true */ BPMNLINT);
  } catch (error) {
    throw new Error(
      'The standalone bpmnlint source could not load the optional peer "bpmnlint". ' +
      'Install bpmnlint, or pass its Linter class as "Linter", or pass a ready "linter".',
      { cause: error }
    );
  }

  // bpmnlint is CommonJS. Its exports arrive as named exports or as `default`.
  const Linter = namespace.Linter || (namespace.default && namespace.default.Linter);

  if (typeof Linter !== 'function') {
    throw new Error('The installed "bpmnlint" exports no Linter class.');
  }

  return Linter;
}
