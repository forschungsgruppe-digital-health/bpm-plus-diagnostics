// What a message of the properties panel shows as its icon (issue #73).
//
// The stylesheet of the library draws the icon as generated content. It has no
// node in the DOM. The panel draws its own icon as an <svg>.

/** The classes that the panel gives to a message, one per severity. */
export const MESSAGES = '.bio-properties-panel-error, .bio-properties-panel-warning, .bio-properties-panel-info';

/** The colour of an icon with the values of `@bpmn-io/theme` 0.3.0. */
export const ICON_COLOURS = {
  error: 'rgb(230, 0, 0)',
  warning: 'rgb(230, 107, 0)',
  info: 'rgb(0, 119, 204)'
};

/**
 * Every icon that a message shows. The answer does not depend on the group. An
 * entry of a closed group has no box, but the styles of its message are known.
 *
 * @param {Element} message
 *
 * @return {Array<{ from: 'library' | 'panel', colour?: string, path?: string }>}
 */
export function iconsOf(message) {
  const icons = [];

  const before = getComputedStyle(message, '::before');

  if (before.content !== 'none' && before.display !== 'none' && parseFloat(before.width) > 0) {
    icons.push({ from: 'library', colour: before.backgroundColor, path: before.clipPath });
  }

  for (const svg of message.querySelectorAll('svg')) {
    if (getComputedStyle(svg).display !== 'none') {
      icons.push({ from: 'panel' });
    }
  }

  return icons;
}

/**
 * Every message of a panel with its severity and its icons.
 *
 * @param {Element} root
 *
 * @return {Array<{ severity: string, text: string, icons: ReturnType<typeof iconsOf> }>}
 */
export function messagesOf(root) {
  return [ ...root.querySelectorAll(MESSAGES) ].map((message) => ({
    severity: /bio-properties-panel-(error|warning|info)(?![\w-])/.exec(message.className)[1],
    text: message.textContent,
    icons: iconsOf(message)
  }));
}
