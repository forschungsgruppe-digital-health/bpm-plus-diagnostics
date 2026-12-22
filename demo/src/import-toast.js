// The import toast of a host with a findings list.
//
// This is the sample examples/integration/import-toast.js of the integration
// guide. The code is the same but for the two imports. The demo imports the
// library from its source folder. demo/test/demo.test.mjs compares the files.

// #region toast
import { IMPORT_SUMMARY_EVENT } from '../../src/core/index.js';
import { createImportToast } from '../../src/host/index.js';

// It takes the options of `createImportToast`, the list and the label of the
// button. Without a list the toast keeps its own button "Show details".
export function createImportToastWithList({ list, label, eventBus, ...options }) {

  // The filter from before the button was pressed. The next import restores it.
  let before = null;

  const toast = createImportToast({
    ...options,
    action: list ? { label, onClick: showInList } : undefined
  });

  function showInList(summary) {
    before = before || list.getFilter();

    list.setCollapsed(false);
    list.setFilter({ severities: [], source: summary.source });

    // First the focus, then the toast. The focus would fall to the page.
    list.element.focus();
    toast.close();
  }

  // Runs after every import, also after one without a warning.
  function show(summary) {
    if (before) {
      const { severities, source } = list.getFilter();

      list.setFilter({
        severities: severities.length ? severities : before.severities,
        source: source === summary.source ? before.source : source
      });

      before = null;
    }

    toast.show(summary);
  }

  // The user picked a source. It takes the place of the one from before.
  const onPick = () => { before = before && { ...before, source: list.getFilter().source }; };

  if (list) {
    list.element.addEventListener('change', onPick);
  }

  const onSummary = ({ summary }) => { show(summary); };

  if (eventBus) {
    eventBus.on(IMPORT_SUMMARY_EVENT, onSummary);
  }

  return {
    ...toast,
    show,
    destroy() {
      if (eventBus) {
        eventBus.off(IMPORT_SUMMARY_EVENT, onSummary);
      }

      if (list) {
        list.element.removeEventListener('change', onPick);
      }

      toast.destroy();
    }
  };
}
// #endregion
