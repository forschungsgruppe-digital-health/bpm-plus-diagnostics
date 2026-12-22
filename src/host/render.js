/**
 * The render hook of banner and toast (issue #46).
 *
 * A host passes `render` to `createBanner()` or `createImportToast()`. The
 * hook decides what a notice shows. It can adjust the default notice, replace
 * it or suppress it.
 *
 * The live region stays with the renderer. The hook only fills it. A hook
 * that fails never breaks the editor: the default notice is shown instead.
 *
 * This file imports nothing.
 */

/**
 * @typedef {HTMLElement | false | null | undefined | void} RenderResult
 *   An element shows that element. `false` shows nothing. No value shows the
 *   default notice.
 */

/**
 * Check the option `render`.
 *
 * @param {unknown} render
 *
 * @return {Function | null}
 */
export function requireRenderHook(render) {
  if (render === undefined || render === null) {
    return null;
  }

  if (typeof render !== 'function') {
    throw new TypeError('"render" must be a function.');
  }

  return render;
}

/**
 * Resolve what a renderer shows for one notice.
 *
 * Without a hook this is the default notice, built exactly once.
 *
 * @param {Object} options
 * @param {Function | null} options.hook
 * @param {'banner' | 'toast'} options.kind
 * @param {Object} options.context   what the hook receives, without `createDefault`
 * @param {() => HTMLElement} options.build   builds a new default notice
 * @param {HTMLElement} options.region   the live region that receives the notice
 *
 * @return {HTMLElement | null}   `null` if the hook suppressed the notice
 */
export function resolveNotice({ hook, kind, context, build, region }) {
  if (!hook) {
    return build();
  }

  /** @type {HTMLElement | null} */
  let created = null;

  // The hook may ask several times. It always gets the same element.
  const createDefault = () => created || (created = build());

  let result;

  try {
    result = hook(Object.freeze({ ...context, createDefault }));

    if (result !== false && result !== undefined && result !== null && !isUsable(result, region)) {
      throw new TypeError(
        '"render" must return an element, false to show nothing, or no value to show the default notice.'
      );
    }
  } catch (error) {
    report(kind, error);

    // The hook may have changed its element half way. Start from a new one.
    return build();
  }

  if (result === false) {
    return null;
  }

  return result || createDefault();
}

// An element that can go into the live region.
function isUsable(value, region) {
  if (typeof value !== 'object' || value.nodeType !== 1) {
    return false;
  }

  // The `contains` of the region only runs on a real node. An object that
  // merely looks like an element makes it throw. Inserting such an object
  // would fail after the hook returned, outside of the guard.
  try {
    return !region.contains.call(value, region);
  } catch {
    return false;
  }
}

// The library has no error channel of its own. An error of a hook is a host
// bug. It goes to the console, as diagram-js does for a failing listener.
function report(kind, error) {
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error(`bpm-plus-diagnostics: the render hook of the ${kind} failed. The default notice is shown.`, error);
  }
}
