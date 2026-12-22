/**
 * The events that tell that an editor is gone.
 *
 * diagram-js and table-js fire `diagram.destroy`. The literal expression and
 * the boxed expression view of dmn-js fire `viewer.destroy` only.
 *
 * They are names of the editors and not names of this library, so they are not
 * in `names.js` and not exported. This file imports nothing.
 */
export const DESTROY_EVENTS = Object.freeze([ 'diagram.destroy', 'viewer.destroy' ]);
