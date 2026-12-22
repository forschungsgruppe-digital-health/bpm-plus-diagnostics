// Test helpers that bootstrap bpmn-js and dmn-js with a module list.
//
// They work in jsdom and in a real browser. jsdom has no SVG layout, so
// anything that depends on geometry belongs in test/browser.
//
// The editors are imported lazily. A test that only needs bpmn-js does not
// load dmn-js and the other way round.

/** @type {Set<{ destroy: () => void }>} */
const instances = new Set();

// dmn-js never destroys the CodeMirror view of a FEEL field. 750 ms after the
// last change that view checks its text once more and asks for an animation
// frame. If the test file has ended by then, jsdom is gone. The run then fails
// with "requestAnimationFrame is not a function", although every test passed.
const FEEL_CHECK_DELAY = 1000;

// A test may replace the timers.
const wait = globalThis.setTimeout;

let feelViewOpened = false;

/**
 * Wait for the last check of the FEEL fields, if a test opened a dmn-js view
 * that has some. The setup file calls this once at the end of a test file.
 *
 * @return {Promise<void>}
 */
export async function settleFeelFields() {
  if (!feelViewOpened) {
    return;
  }

  feelViewOpened = false;

  await new Promise((resolve) => wait(resolve, FEEL_CHECK_DELAY));
}

/**
 * Create a sized container and attach it to the document.
 *
 * @param {{ width?: number, height?: number }} [size]
 * @return {HTMLElement}
 */
export function createContainer({ width = 900, height = 600 } = {}) {
  const container = document.createElement('div');

  container.className = 'bpd-test-container';
  container.style.width = `${width}px`;
  container.style.height = `${height}px`;

  document.body.appendChild(container);

  return container;
}

function track(editor, container) {
  const instance = {
    destroy() {
      if (!instances.delete(instance)) {
        return;
      }

      editor.destroy();
      container.remove();
    }
  };

  instances.add(instance);

  return instance.destroy;
}

/**
 * Destroy every editor that a bootstrap helper created.
 * The setup file calls this after each test.
 */
export function destroyAll() {
  for (const instance of [ ...instances ]) {
    instance.destroy();
  }
}

/**
 * Bootstrap a bpmn-js modeler.
 *
 * @param {Object} [options]
 * @param {Object[]} [options.modules] additional diagram-js modules
 * @param {string} [options.xml] diagram to import. Without it the modeler stays empty.
 * @param {Object} [options.config] further bpmn-js options. They are merged into the constructor options.
 *
 * @return {Promise<{
 *   modeler: Object,
 *   container: HTMLElement,
 *   warnings: Object[],
 *   get: (name: string, strict?: boolean) => any,
 *   destroy: () => void
 * }>}
 */
export async function bootstrapBpmnModeler({ modules = [], xml, config = {} } = {}) {
  const { default: BpmnModeler } = await import('bpmn-js/lib/Modeler');

  const container = config.container || createContainer();

  const modeler = new BpmnModeler({
    ...config,
    container,
    additionalModules: [ ...(config.additionalModules || []), ...modules ]
  });

  const destroy = track(modeler, container);

  let warnings = [];

  if (xml) {
    try {
      ({ warnings } = await modeler.importXML(xml));
    } catch (error) {
      destroy();

      throw error;
    }
  }

  return {
    modeler,
    container,
    warnings,
    get: (name, strict) => modeler.get(name, strict),
    destroy
  };
}

/**
 * Views of dmn-js that accept additional modules.
 */
export const DMN_VIEWS = [ 'drd', 'decisionTable', 'literalExpression', 'boxedExpression' ];

/**
 * Bootstrap a dmn-js modeler.
 *
 * dmn-js has one editor per view. Modules are therefore given per view.
 * A plain array is a shortcut for the DRD view, the only diagram-js canvas.
 *
 * @param {Object} [options]
 * @param {Object[] | Record<string, Object[]>} [options.modules] additional modules, per view or for the DRD
 * @param {string} [options.xml] diagram to import. Without it the modeler stays empty.
 * @param {Object} [options.config] further dmn-js options. They are merged into the constructor options.
 *
 * @return {Promise<{
 *   modeler: Object,
 *   container: HTMLElement,
 *   warnings: Object[],
 *   getActiveViewer: () => Object | undefined,
 *   get: (name: string, strict?: boolean) => any,
 *   openView: (match: string | ((view: Object) => boolean)) => Promise<Object>,
 *   destroy: () => void
 * }>}
 */
export async function bootstrapDmnModeler({ modules = {}, xml, config = {} } = {}) {
  const { default: DmnModeler } = await import('dmn-js/lib/Modeler');

  const modulesByView = Array.isArray(modules) ? { drd: modules } : modules;

  for (const view of Object.keys(modulesByView)) {
    if (!DMN_VIEWS.includes(view)) {
      throw new Error(`unknown dmn-js view "${view}". Known views: ${DMN_VIEWS.join(', ')}`);
    }
  }

  const container = config.container || createContainer();

  const viewConfig = {};

  for (const view of DMN_VIEWS) {
    const additional = [
      ...((config[view] && config[view].additionalModules) || []),
      ...(modulesByView[view] || [])
    ];

    if (config[view] || additional.length) {
      viewConfig[view] = { ...config[view], additionalModules: additional };
    }
  }

  const modeler = new DmnModeler({ ...config, ...viewConfig, container });

  // Every view but the DRD can have FEEL fields. `views.changed` comes too late,
  // dmn-js delays it.
  modeler.on('import.render.start', ({ view }) => {
    feelViewOpened = feelViewOpened || view.type !== 'drd';
  });

  const destroy = track(modeler, container);

  let warnings = [];

  if (xml) {
    try {
      ({ warnings } = await modeler.importXML(xml));
    } catch (error) {
      destroy();

      throw error;
    }
  }

  const getActiveViewer = () => modeler.getActiveViewer();

  return {
    modeler,
    container,
    warnings,
    getActiveViewer,

    // Services of the active view. dmn-js itself has no service container.
    get: (name, strict) => getActiveViewer().get(name, strict),

    /**
     * Open a view by its type ('drd', 'decisionTable', 'literalExpression', …),
     * by the ID of its element or by a predicate.
     */
    async openView(match) {
      const predicate = typeof match === 'function'
        ? match
        : (view) => view.type === match || (view.element && view.element.id === match);

      const view = modeler.getViews().find(predicate);

      if (!view) {
        throw new Error(`no dmn-js view matches ${String(match)}`);
      }

      await modeler.open(view);

      return getActiveViewer();
    },

    destroy
  };
}
