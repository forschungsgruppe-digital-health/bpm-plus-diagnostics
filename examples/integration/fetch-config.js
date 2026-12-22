// A host that loads its display configuration when it starts.
//
// docs/integration-guide.md shows this file.
// test/browser/docs-samples/integration.test.js runs it.

// #region fetch
import { createBpmnHost } from './bpmn-host.js';

// The file lies next to the page. An operator can change it without a new build.
export async function startBpmnHost(slots, url = './diagnostics.json') {
  const response = await fetch(url, { cache: 'no-cache' });

  if (!response.ok) {
    throw new Error(`${url} answers with the status ${response.status}.`);
  }

  return createBpmnHost({ ...slots, config: await response.json() });
}
// #endregion
