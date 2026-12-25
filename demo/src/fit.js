// The first view of the BPMN diagram.
//
// `canvas.zoom('fit-viewport')` fits the diagram into the whole canvas. The palette lies
// over the left edge of it. In a narrow window it covered the first element.

// The room between the palette, the diagram and the right edge of the canvas, in pixels.
const ROOM = 20;

/**
 * Fit the diagram into the room beside the palette.
 *
 * @param {Object} viewbox   what `canvas.viewbox()` returns once the diagram fits the canvas
 * @param {number} paletteEnd   the distance from the left edge of the canvas to the right
 *   edge of the palette, in pixels
 *
 * @return {{ x: number, y: number, width: number, height: number } | null} the viewbox to
 *   set. `null` if the palette covers no part of the diagram.
 */
export function besidePalette({ x, y, width, height, scale, inner, outer }, paletteEnd) {
  const start = paletteEnd + ROOM;

  if ((inner.x - x) * scale >= start) {
    return null;
  }

  const room = outer.width - start - ROOM;
  const newScale = Math.min(scale, room / inner.width);

  const newWidth = width * scale / newScale;
  const newHeight = height * scale / newScale;

  return {

    // The middle of the diagram is the middle of the room beside the palette.
    x: inner.x + inner.width / 2 - (start + room / 2) / newScale,
    y: y + height / 2 - newHeight / 2,
    width: newWidth,
    height: newHeight
  };
}
