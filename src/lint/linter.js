/**
 * Creation of the standalone linter for both lint sources.
 *
 * bpmnlint and dmnlint are optional peers. This file never imports one
 * statically. It loads the given peer on demand, and only if the host passed
 * neither a linter nor the `Linter` class.
 *
 * Internal. `src/lint` belongs to the lint sources. No subpath export names
 * it. Each source binds the name of its own peer.
 */

/**
 * @typedef {{ lint: (moddleRoot: Object, config?: Object) => Promise<Record<string, Object[]>> }} LinterLike
 *
 * @typedef {new (options: { config: Object, resolver: Object }) => LinterLike} LinterConstructor
 *
 * @typedef {Object} LinterOptions
 * @property {LinterLike} [linter]   a ready linter. The source uses it for every run and cannot reset its rules.
 * @property {LinterConstructor} [Linter]   the `Linter` class of the peer
 * @property {Object} [config]   a lint configuration, for example `{ extends: 'bpmnlint:recommended' }`
 * @property {Object} [resolver]   resolves the rules and configurations, for example a packed config
 */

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
 * Tell whether the options name any part of a linter. A part alone, for example
 * `config` without `resolver`, is a mistake of the host and not a missing
 * linter. `assertLinterOptions` reports it.
 *
 * @param {LinterOptions | null | undefined} options
 *
 * @return {boolean}
 */
export function namesLinter(options) {
  return Boolean(options) && [ 'linter', 'Linter', 'config', 'resolver' ].some(
    (name) => options[name] !== undefined && options[name] !== null
  );
}

/**
 * Check the linter options.
 *
 * @param {LinterOptions | null | undefined} options
 * @param {string} peer   the package that brings the linter, `bpmnlint` or `dmnlint`
 *
 * @throws {TypeError} if the options do not describe a linter
 */
export function assertLinterOptions(options, peer) {
  options = options || {};

  if (options.linter !== undefined && options.linter !== null) {
    if (typeof options.linter.lint !== 'function') {
      throw new TypeError(`"linter" must be a ${peer} Linter. It needs a lint() method.`);
    }

    return;
  }

  if (options.Linter !== undefined && options.Linter !== null && typeof options.Linter !== 'function') {
    throw new TypeError(`"Linter" must be the Linter class of ${peer}.`);
  }

  if (!options.config || !options.resolver) {
    throw new TypeError('The standalone linter needs "linter" or both "config" and "resolver".');
  }
}

/**
 * Create the linter that the options describe.
 *
 * The order is `linter`, then `Linter` with `config` and `resolver`, then the
 * optional peer with `config` and `resolver`. A ready `linter` is returned as it
 * is. In the other two cases every call creates a new linter.
 *
 * @param {LinterOptions} options
 * @param {string} peer   the package that brings the linter, `bpmnlint` or `dmnlint`
 *
 * @return {Promise<LinterLike>} rejects if the options are invalid or if
 *   the peer is needed and cannot be loaded
 */
export async function createLinter(options, peer) {
  assertLinterOptions(options, peer);

  if (options.linter) {
    return options.linter;
  }

  const Linter = options.Linter || await loadLinterClass(peer);

  return new Linter({ config: options.config, resolver: options.resolver });
}

/**
 * Load the `Linter` class of an optional peer.
 *
 * The name is not a literal inside `import()`. A bundler therefore does not
 * try to resolve the optional peer in a host that does not install it.
 *
 * @param {string} peer   `bpmnlint` or `dmnlint`
 *
 * @return {Promise<LinterConstructor>}
 */
export async function loadLinterClass(peer) {
  let namespace;

  try {
    namespace = await import(/* @vite-ignore */ /* webpackIgnore: true */ peer);
  } catch (error) {
    throw new Error(
      `The standalone ${peer} source could not load the optional peer "${peer}". ` +
      `Install ${peer}, or pass its Linter class as "Linter", or pass a ready "linter".`,
      { cause: error }
    );
  }

  // The linters are CommonJS. Their exports arrive as named exports or as `default`.
  const Linter = namespace.Linter || (namespace.default && namespace.default.Linter);

  if (typeof Linter !== 'function') {
    throw new Error(`The installed "${peer}" exports no Linter class.`);
  }

  return Linter;
}
