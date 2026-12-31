// Stands for the hook file of an extension that sends its own panel errors.
//
// bpmn-extension-medical-terminology shipped the hook up to version
// 1.0.0-rc.4 as extension/src/properties-panel/usePropertiesPanelError.js.
// The test support holds a verbatim copy of it. The samples of the migration
// guide import it from here, the way an entry of such an extension does.
export { usePropertiesPanelErrors } from '../../test/browser/support/legacy-errors-hook.js';
