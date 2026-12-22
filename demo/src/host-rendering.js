// The render hooks of the host shell (option `render` of `createBanner` and
// `createImportToast`). The control "Host rendering" switches them on.
//
// The two hooks show the two ways to change a notice.
//
// - The banner hook replaces the default notice with a status line of the host.
// - The toast hook adjusts the default notice. It adds one line.
//
// See docs/host-renderers.md of the library for the rules of a hook.
import { HOST_TEXTS } from '../../src/host/index.js';

const SEVERITY_TEXTS = {
  error: HOST_TEXTS.ERROR_PREFIX,
  warning: HOST_TEXTS.WARNING_PREFIX,
  info: HOST_TEXTS.INFO_PREFIX
};

/** The label that marks the status line as an element of the host. */
export const HOST_TAG = 'Host status line';

/** The line that the toast hook adds to the default notice. */
export const HOST_NOTE = 'Added by the render hook of the host (synthetic).';

function create(tag, className, text) {
  const node = document.createElement(tag);

  node.className = className;

  if (text) {
    node.textContent = text;
  }

  return node;
}

function button(className, text, onClick) {
  const node = create('button', className, text);

  node.type = 'button';
  node.addEventListener('click', onClick);

  return node;
}

/**
 * Replace. The banner shows a status line of the host instead of the default
 * notice.
 *
 * The element sets no role. The live region of the banner has one. The
 * severity shows as text. The action of the finding and a close control stay.
 *
 * @param {Object} context   what the banner hands to its hook
 *
 * @return {HTMLElement}
 */
export function bannerHook({ finding, severity, translate, close }) {
  const notice = create('div', `demo-host-notice demo-host-notice--${severity}`);

  notice.append(
    create('span', 'demo-host-notice__tag', HOST_TAG),
    create('strong', 'demo-host-notice__severity', translate(SEVERITY_TEXTS[severity])),

    // Text, not markup.
    create('span', 'demo-host-notice__text', finding.message)
  );

  if (finding.action) {
    notice.append(button('demo-host-notice__action', finding.action.label, () => finding.action.onClick()));
  }

  notice.append(button('demo-host-notice__close', translate(HOST_TEXTS.CLOSE), close));

  return notice;
}

/**
 * Adjust. The toast keeps the default notice with its action and its close
 * button. The hook adds one line to the text column.
 *
 * @param {Object} context   what the toast hands to its hook
 *
 * @return {HTMLElement}
 */
export function toastHook({ createDefault }) {
  const notice = createDefault();

  notice.querySelector('.bpd-notice__body').append(create('p', 'demo-host-note', HOST_NOTE));

  return notice;
}
