// A host that renders banner and toast through its own channels.
//
// docs/integration-guide.md shows this file.
// test/unit/docs-samples/integration.test.js runs it.

// #region channels
import {
  CHANGED_EVENT,
  IMPORT_SUMMARY_EVENT,
  NOTIFY_EVENT
} from '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

export function connectHostChannels(editor, { showStatus, showBanner, showToast }) {
  const eventBus = editor.get('eventBus');

  // Fires once per effective change. `findings` is the complete list.
  eventBus.on(CHANGED_EVENT, ({ findings }) => {
    showStatus(findings);
  });

  // Fires once per new key of a finding with the scope `application`.
  eventBus.on(NOTIFY_EVENT, ({ finding }) => {
    showBanner(finding);
  });

  // Fires once per import. Needs the module of `./import`.
  eventBus.on(IMPORT_SUMMARY_EVENT, ({ summary }) => {
    showToast(summary);
  });
}
// #endregion
