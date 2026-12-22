// Synthetic fixtures for unit and browser tests.
//
// The diagrams are loaded as raw strings by Vite, so the same import works
// in jsdom and in the browser.
import simpleBpmn from './simple.bpmn?raw';
import importWarningBpmn from './import-warning.bpmn?raw';
import simpleDmn from './simple.dmn?raw';
import collapsedSubprocessBpmn from './collapsed-subprocess.bpmn?raw';

export { simpleBpmn, importWarningBpmn, simpleDmn, collapsedSubprocessBpmn };
