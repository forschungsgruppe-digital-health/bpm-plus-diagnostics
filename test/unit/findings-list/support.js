// Synthetic findings for the tests of the findings list.

/**
 * @param {string} key
 * @param {Object} [overrides]
 */
export function finding(key, overrides = {}) {
  return {
    key,
    source: 'synthetic',
    severity: 'error',
    scope: { type: 'element', elementId: 'Task_1' },
    message: `Synthetic finding ${key}`,
    ...overrides
  };
}

/**
 * Five findings after the editor mockup: one error, two warnings, two infos,
 * from three sources, with all four scope types.
 */
export function sketchFindings() {
  return [
    finding('info:histology', {
      source: 'terminology-check',
      severity: 'info',
      scope: { type: 'element', elementId: 'EndEvent_1' },
      message: 'Code system version 2025 not available, using 2024'
    }),
    finding('warning:import', {
      source: 'import',
      severity: 'warning',
      scope: { type: 'diagram' },
      message: 'Unparsable content <mt:Foo> detected, line 42'
    }),
    finding('error:lint', {
      source: 'bpmnlint',
      severity: 'error',
      scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
      message: 'mt:Annotation requires a non-empty valid "id" attribute'
    }),
    finding('info:server', {
      source: 'terminology-request',
      severity: 'info',
      scope: { type: 'application' },
      message: 'Terminology server tx.example.org unreachable',
      detail: 'tx.example.org, HTTP 503'
    }),
    finding('warning:code', {
      source: 'terminology-check',
      severity: 'warning',
      scope: { type: 'element', elementId: 'Task_1' },
      message: 'Code DEMO-042 is inactive on tx.example.org',
      checkedAt: Date.UTC(2026, 0, 15, 10, 42)
    })
  ];
}

export function rowsOf(root) {
  return [ ...root.querySelectorAll('tbody tr') ];
}

export function cellsOf(row) {
  return [ ...row.children ].map((cell) => cell.textContent);
}

export function statusOf(root) {
  return root.querySelector('[role="status"]').textContent;
}

export function filterButton(root, severity) {
  return root.querySelector(`.bpd-list__filter[data-severity="${severity}"]`);
}

export function press(target, key, init = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });

  target.dispatchEvent(event);

  return event;
}
