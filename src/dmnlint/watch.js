/**
 * Listeners on the editors of the dmn-js views.
 *
 * dmn-js creates one editor per view type, on demand. Each editor has an
 * event bus of its own. The manager announces a new editor with
 * `viewer.created`. This helper binds the same listeners to every editor.
 *
 * It uses the public API of dmn-js only. This file imports no bpmn.io package.
 */

/**
 * The events that tell that the model changed. Every editor of dmn-js fires
 * `elements.changed`. The editors with a command stack fire the other one.
 */
export const CHANGE_EVENTS = Object.freeze([ 'commandStack.changed', 'elements.changed' ]);

/**
 * The events that tell that an editor is gone. diagram-js and table-js fire
 * `diagram.destroy`. The literal expression and the boxed expression view
 * fire `viewer.destroy` only.
 */
export const DESTROY_EVENTS = Object.freeze([ 'diagram.destroy', 'viewer.destroy' ]);

/**
 * Check that a value is a dmn-js instance.
 *
 * @param {unknown} dmnModeler
 * @param {string} caller   the name of the calling function, for the message
 *
 * @throws {TypeError}
 */
export function assertDmnModeler(dmnModeler, caller) {
  const methods = [ 'on', 'off', 'getActiveViewer', 'getDefinitions' ];

  if (!dmnModeler || methods.some((method) => typeof dmnModeler[method] !== 'function')) {
    throw new TypeError(`${caller}() needs a dmn-js instance with "${methods.join('", "')}".`);
  }
}

/**
 * Bind listeners to every editor of a dmn-js instance, now and later.
 *
 * @param {{ on: Function, off: Function, getActiveViewer: Function }} dmnModeler
 * @param {Record<string, (event: any, viewer: Object) => void>} listeners   by event name.
 *   The return value of a listener is dropped, so it never changes an event.
 * @param {(viewer: Object) => void} [onViewer]   called once per editor, before
 *   its listeners are bound
 *
 * @return {() => void} removes all listeners
 */
export function watchViewers(dmnModeler, listeners, onViewer) {

  /** @type {Array<{ eventBus: { off: Function }, event: string, callback: Function }>} */
  const bound = [];

  const seen = new WeakSet();

  const bind = (viewer) => {
    if (!viewer || typeof viewer.get !== 'function' || seen.has(viewer)) {
      return;
    }

    seen.add(viewer);

    if (typeof onViewer === 'function') {
      onViewer(viewer);
    }

    const eventBus = viewer.get('eventBus', false);

    if (!eventBus || typeof eventBus.on !== 'function') {
      return;
    }

    for (const event of Object.keys(listeners)) {
      const callback = (payload) => {
        listeners[event](payload, viewer);
      };

      eventBus.on(event, callback);

      bound.push({ eventBus, event, callback });
    }
  };

  const onViewerCreated = (event) => {
    bind(event && event.viewer);
  };

  // An editor that was created before this call is found when it is active.
  const onViewsChanged = () => {
    bind(dmnModeler.getActiveViewer());
  };

  dmnModeler.on('viewer.created', onViewerCreated);
  dmnModeler.on('views.changed', onViewsChanged);

  bind(dmnModeler.getActiveViewer());

  return () => {
    dmnModeler.off('viewer.created', onViewerCreated);
    dmnModeler.off('views.changed', onViewsChanged);

    for (const { eventBus, event, callback } of bound.splice(0)) {
      if (typeof eventBus.off === 'function') {
        eventBus.off(event, callback);
      }
    }
  };
}
