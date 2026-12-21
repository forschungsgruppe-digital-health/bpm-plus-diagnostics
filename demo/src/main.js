// Placeholder entry of the demo. It only proves that the library sources can
// be bundled. The real demo follows in issue #19.
import * as core from '../../src/core/index.js';
import * as host from '../../src/host/index.js';

const loaded = { '.': core, './host': host };

const list = document.getElementById('subpaths');

for (const [ subpath, namespace ] of Object.entries(loaded)) {
  const item = document.createElement('li');

  item.textContent = `${subpath} (${Object.keys(namespace).length} exports)`;
  list.append(item);
}
