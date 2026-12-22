// Render hooks for the banner and the import toast of a host.
//
// docs/host-renderers.md shows this file.
// test/unit/docs-samples/host-renderers.test.js runs it.

// #region wiring
import { HOST_TEXTS, createBanner, createImportToast }
  from '@forschungsgruppe-digital-health/bpm-plus-diagnostics/host';

export function createHostNotices({ bannerSlot, canvas, diagnostics, eventBus, translate, statusUrl }) {
  const banner = createBanner({
    container: bannerSlot,
    diagnostics,
    translate,
    render: bannerHook(statusUrl)
  });

  const toast = createImportToast({
    container: canvas,
    eventBus,
    translate,
    showFailed: true,
    render: toastHook
  });

  return { banner, toast };
}
// #endregion

// #region banner
export function bannerHook(statusUrl) {
  return (context) => {
    const { finding, createDefault, translate } = context;

    // Suppress. The host shows the session state in its own header.
    if (finding.key.startsWith('session:')) {
      return false;
    }

    // Replace. The host has its own look for information.
    if (finding.severity === 'info') {
      return plainNotice(context, finding.message);
    }

    // Adjust. A network finding gets a link to the status page.
    if (finding.key.startsWith('network:')) {
      const notice = createDefault();
      const link = document.createElement('a');

      link.href = statusUrl;
      link.textContent = translate('Status page');

      notice.querySelector('.bpd-notice__body').appendChild(link);

      return notice;
    }

    // No value. The banner shows the default notice.
  };
}
// #endregion

// #region toast
export function toastHook(context) {
  const { summary, createDefault } = context;

  // Suppress. The host shows a failed import in its own dialog.
  if (summary.failed) {
    return false;
  }

  // Replace. A single warning needs no details list.
  if (summary.warningCount === 1) {
    return plainNotice(context, summary.detail || summary.message);
  }

  // Adjust. The default notice keeps its action and its close button.
  const notice = createDefault();

  notice.dataset.warnings = String(summary.warningCount);

  return notice;
}
// #endregion

// #region replacement
const SEVERITY_TEXTS = {
  error: HOST_TEXTS.ERROR_PREFIX,
  warning: HOST_TEXTS.WARNING_PREFIX,
  info: HOST_TEXTS.INFO_PREFIX
};

// A notice of the host. It sets no role. The live region around it has one.
export function plainNotice({ severity, translate, close }, text) {
  const notice = document.createElement('div');

  notice.className = `host-notice host-notice--${severity}`;

  // The severity as text. Colour is never the only signal.
  const prefix = document.createElement('strong');

  prefix.textContent = `${translate(SEVERITY_TEXTS[severity])} `;

  const message = document.createElement('span');

  message.textContent = text;

  // A replacement brings its own close control. It is a button with a name.
  const button = document.createElement('button');

  button.type = 'button';
  button.textContent = translate(HOST_TEXTS.CLOSE);
  button.addEventListener('click', close);

  notice.append(prefix, message, button);

  return notice;
}
// #endregion
