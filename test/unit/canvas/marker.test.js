// The DOM of one marker: structure, ARIA attributes and the open state.
//
// jsdom has no layout. Positions and real pointer or keyboard input are
// covered in test/browser/canvas-markers.test.js.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMarker, createSeverityIcon, sortFindings } from '../../../src/canvas/index.js';

const error = {
  key: 'synthetic:error',
  source: 'sample-a',
  severity: 'error',
  scope: { type: 'element', elementId: 'Task_1' },
  message: 'Synthetic error.'
};

const warning = {
  key: 'synthetic:warning',
  source: 'sample-b',
  severity: 'warning',
  scope: { type: 'entry', elementId: 'Task_1', entryId: 'name' },
  message: 'Synthetic warning.',
  detail: 'tx.example.org, HTTP 503'
};

const info = {
  key: 'synthetic:info',
  source: 'sample-a',
  severity: 'info',
  scope: { type: 'element', elementId: 'Task_1' },
  message: 'Synthetic info.'
};

/** @type {Array<{ destroy: () => void }>} */
const markers = [];

// How long a list waits for the pointer, in milliseconds.
const CLOSE_DELAY = 250;

afterEach(() => {
  while (markers.length) {
    markers.pop().destroy();
  }

  vi.useRealTimers();
});

function mount(findings, options = {}) {
  const marker = createMarker({ document, ...options });

  markers.push(marker);

  marker.update(findings);
  document.body.append(marker.root);

  return marker;
}

function fire(target, type, init = {}) {
  const event = type.startsWith('key')
    ? new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init })
    : new MouseEvent(type, { bubbles: type !== 'mouseenter' && type !== 'mouseleave', ...init });

  target.dispatchEvent(event);

  return event;
}

describe('marker structure', () => {

  it('is a button with a label that counts the findings', () => {
    const { button } = mount([ warning, error, { ...error, key: 'synthetic:error-2' } ]);

    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('2 errors, 1 warning');
  });

  it('shows the most severe severity', () => {
    expect(mount([ info, warning ]).root.dataset.severity).toBe('warning');
    expect(mount([ info, error, warning ]).root.dataset.severity).toBe('error');
    expect(mount([ info ]).root.dataset.severity).toBe('info');
  });

  it('carries one decorative icon with shape and glyph', () => {
    const { button, root } = mount([ warning ]);

    const icons = button.querySelectorAll('svg');

    expect(icons).toHaveLength(1);
    expect(icons[0].getAttribute('aria-hidden')).toBe('true');
    expect(icons[0].classList.contains('bpd-icon--warning')).toBe(true);
    expect(icons[0].querySelectorAll('.bpd-icon__shape')).toHaveLength(1);
    expect(icons[0].querySelectorAll('.bpd-icon__glyph').length).toBeGreaterThan(0);
    expect(root.classList.contains('bpd-marker--warning')).toBe(true);
  });

  it('describes the button with the list of findings', () => {
    const { button, list } = mount([ info, error, warning ]);

    expect(list.getAttribute('role')).toBe('tooltip');
    expect(list.id).toMatch(/^bpd-marker-list-\d+$/);
    expect(button.getAttribute('aria-describedby')).toBe(list.id);

    const items = [ ...list.querySelectorAll('li') ];

    // The most severe finding comes first.
    expect(items.map((item) => item.dataset.severity)).toEqual([ 'error', 'warning', 'info' ]);
    expect(items[0].textContent).toBe('Error: Synthetic error. sample-a');
    expect(items[1].textContent).toBe('Warning: Synthetic warning. tx.example.org, HTTP 503 sample-b');
    expect(items[1].querySelector('.bpd-marker__detail').textContent).toBe('tx.example.org, HTTP 503');
    expect(items[2].querySelector('.bpd-marker__source').textContent).toBe('sample-a');
  });

  it('gives every list its own ID', () => {
    expect(mount([ error ]).list.id).not.toBe(mount([ error ]).list.id);
  });

  it('sets messages as text, never as markup', () => {
    const { list } = mount([ { ...error, message: '<img src=x onerror="window.bpdInjected = true">' } ]);

    expect(list.querySelector('img')).toBeNull();
    expect(list.querySelector('.bpd-marker__message').textContent).toContain('<img');
  });

  it('translates the label and the severity names', () => {
    const translate = (template, replacements = {}) => {
      const german = { '{count} error': '{count} Fehler', 'Error': 'Fehler' };

      return (german[template] || template).replace('{count}', replacements.count);
    };

    const { button, list } = mount([ error ], { translate });

    expect(button.getAttribute('aria-label')).toBe('1 Fehler');
    expect(list.querySelector('.bpd-visually-hidden').textContent).toBe('Fehler: ');
  });

  it('uses the prefix bpd- for every class', () => {
    const { root } = mount([ info, error, warning ]);

    const classes = [ root, ...root.querySelectorAll('*') ].flatMap((node) => [ ...node.classList ]);

    expect(classes.length).toBeGreaterThan(10);
    expect(classes.filter((name) => !name.startsWith('bpd-'))).toEqual([]);
  });

  it('updates in place', () => {
    const marker = mount([ error ]);
    const { root, button, list } = marker;

    marker.update([ warning, info ]);

    expect(marker.root).toBe(root);
    expect(marker.button).toBe(button);
    expect(root.dataset.severity).toBe('warning');
    expect(root.classList.contains('bpd-marker--error')).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('1 warning, 1 info');
    expect(button.querySelectorAll('svg')).toHaveLength(1);
    expect(list.querySelectorAll('li')).toHaveLength(2);
  });
});

describe('marker list', () => {

  it('is closed at first', () => {
    const marker = mount([ error ]);

    expect(marker.isOpen()).toBe(false);
    expect(marker.list.hidden).toBe(true);
  });

  it('opens on hover and closes when the pointer has left', () => {
    vi.useFakeTimers();

    const marker = mount([ error ]);

    fire(marker.root, 'mouseenter');

    expect(marker.isOpen()).toBe(true);
    expect(marker.list.hidden).toBe(false);
    expect(marker.root.classList.contains('bpd-marker--open')).toBe(true);

    fire(marker.root, 'mouseleave');
    vi.advanceTimersByTime(CLOSE_DELAY);

    expect(marker.isOpen()).toBe(false);
    expect(marker.list.hidden).toBe(true);
  });

  it('waits for a pointer on its way to the list', () => {
    vi.useFakeTimers();

    const marker = mount([ error ]);

    fire(marker.root, 'mouseenter');
    fire(marker.root, 'mouseleave');
    vi.advanceTimersByTime(CLOSE_DELAY - 1);

    expect(marker.isOpen()).toBe(true);

    // The list is a child of the root, so the root sees the pointer again.
    fire(marker.root, 'mouseenter');
    vi.advanceTimersByTime(10 * CLOSE_DELAY);

    expect(marker.isOpen()).toBe(true);
  });

  it('does not wait after Escape, and opens on the next hover', () => {
    const marker = mount([ error ]);

    fire(marker.root, 'mouseenter');
    fire(marker.root, 'mouseleave');
    fire(document.body, 'keydown', { key: 'Escape' });

    expect(marker.isOpen()).toBe(false);

    fire(marker.root, 'mouseenter');

    expect(marker.isOpen()).toBe(true);
  });

  it('does not wait after close(), and opens on the next hover', () => {
    const marker = mount([ error ]);

    fire(marker.root, 'mouseenter');
    fire(marker.root, 'mouseleave');
    marker.close();

    expect(marker.isOpen()).toBe(false);

    fire(marker.root, 'mouseenter');

    expect(marker.isOpen()).toBe(true);
  });

  it.each([ 'hover', 'focus' ])('does not wait once another marker opens on %s', (way) => {
    const marker = mount([ error ]);
    const other = mount([ warning ]);

    fire(marker.root, 'mouseenter');
    fire(marker.root, 'mouseleave');

    if (way === 'hover') {
      fire(other.root, 'mouseenter');
    } else {
      other.button.focus();
    }

    expect(marker.isOpen()).toBe(false);
    expect(other.isOpen()).toBe(true);
  });

  it('leaves no timer behind', () => {
    vi.useFakeTimers();

    const marker = mount([ error ]);

    fire(marker.root, 'mouseenter');
    fire(marker.root, 'mouseleave');

    expect(vi.getTimerCount()).toBe(1);

    marker.destroy();

    expect(vi.getTimerCount()).toBe(0);
    expect(marker.isOpen()).toBe(false);
  });

  it('opens on focus and closes on blur', () => {
    const marker = mount([ error ]);

    marker.button.focus();

    expect(marker.isOpen()).toBe(true);

    marker.button.blur();

    expect(marker.isOpen()).toBe(false);
  });

  it('stays open while either the pointer or the focus is on it', () => {
    vi.useFakeTimers();

    const marker = mount([ error ]);

    marker.button.focus();
    fire(marker.root, 'mouseenter');
    fire(marker.root, 'mouseleave');
    vi.advanceTimersByTime(10 * CLOSE_DELAY);

    expect(marker.isOpen()).toBe(true);
  });

  it('closes on Escape and uses the key press up', () => {
    const marker = mount([ error ]);
    const outside = vi.fn();

    document.body.addEventListener('keydown', outside);

    try {
      marker.button.focus();

      const event = fire(marker.button, 'keydown', { key: 'Escape' });

      expect(marker.isOpen()).toBe(false);
      expect(event.defaultPrevented).toBe(true);
      expect(outside).not.toHaveBeenCalled();

      // The focus stays where it was.
      expect(document.activeElement).toBe(marker.button);
    } finally {
      document.body.removeEventListener('keydown', outside);
    }
  });

  it('closes a hovered list on Escape without taking the key from the page', () => {
    const marker = mount([ error ]);
    const outside = vi.fn();

    document.body.addEventListener('keydown', outside);

    try {
      fire(marker.root, 'mouseenter');
      fire(document.body, 'keydown', { key: 'Escape' });

      expect(marker.isOpen()).toBe(false);
      expect(outside).toHaveBeenCalledTimes(1);
    } finally {
      document.body.removeEventListener('keydown', outside);
    }
  });

  it('ignores other keys', () => {
    const marker = mount([ error ]);

    marker.button.focus();
    fire(marker.button, 'keydown', { key: 'a' });

    expect(marker.isOpen()).toBe(true);
  });

  it('stays closed after Escape until pointer and focus have left', () => {
    const marker = mount([ error ]);

    marker.button.focus();
    fire(marker.button, 'keydown', { key: 'Escape' });
    fire(marker.root, 'mouseenter');

    expect(marker.isOpen()).toBe(false);

    fire(marker.root, 'mouseleave');
    marker.button.blur();
    marker.button.focus();

    expect(marker.isOpen()).toBe(true);
  });

  it('opens again on a click after Escape', () => {
    const marker = mount([ error ]);

    marker.button.focus();
    fire(marker.button, 'keydown', { key: 'Escape' });
    marker.button.click();

    expect(marker.isOpen()).toBe(true);
  });

  it('closes on close() until pointer and focus have left', () => {
    const marker = mount([ error ]);

    fire(marker.root, 'mouseenter');
    marker.close();

    expect(marker.isOpen()).toBe(false);
    expect(marker.list.hidden).toBe(true);

    // The pointer is still on the marker.
    marker.button.focus();

    expect(marker.isOpen()).toBe(false);

    fire(marker.root, 'mouseleave');
    marker.button.blur();
    fire(marker.root, 'mouseenter');

    expect(marker.isOpen()).toBe(true);
  });

  it('listens on the document only while the list is open', () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');

    try {
      const marker = mount([ error ]);

      expect(add).not.toHaveBeenCalled();

      marker.button.focus();

      expect(add).toHaveBeenCalledTimes(1);
      expect(add.mock.calls[0][0]).toBe('keydown');

      marker.button.blur();

      expect(remove).toHaveBeenCalledTimes(1);
      expect(remove.mock.calls[0]).toEqual(add.mock.calls[0]);
    } finally {
      add.mockRestore();
      remove.mockRestore();
    }
  });

  it('removes its listener and its DOM on destroy', () => {
    const remove = vi.spyOn(document, 'removeEventListener');

    try {
      const marker = mount([ error ]);

      marker.button.focus();
      marker.destroy();

      expect(remove).toHaveBeenCalledTimes(1);
      expect(marker.isOpen()).toBe(false);
      expect(marker.root.isConnected).toBe(false);
    } finally {
      remove.mockRestore();
    }
  });

  it('flips the list when it would leave the boundary', () => {
    const marker = mount([ error ], {
      getBoundary: () => ({ left: 0, top: 0, right: 300, bottom: 200 })
    });

    marker.root.getBoundingClientRect = () => ({ left: 250, top: 20, right: 274, bottom: 44, width: 24, height: 24 });
    marker.list.getBoundingClientRect = () => ({ left: 250, top: -60, right: 450, bottom: 20, width: 200, height: 80 });

    marker.button.focus();

    expect(marker.list.classList.contains('bpd-marker__list--end')).toBe(true);
    expect(marker.list.classList.contains('bpd-marker__list--below')).toBe(true);
  });

  it('places an open list again when its findings change', () => {
    const marker = mount([ error ], {
      getBoundary: () => ({ left: 0, top: 0, right: 600, bottom: 400 })
    });

    let height = 80;

    marker.root.getBoundingClientRect = () => ({ left: 100, top: 100, right: 124, bottom: 124, width: 24, height: 24 });
    marker.list.getBoundingClientRect = () => ({ left: 100, top: 100 - height, right: 300, bottom: 100, width: 200, height });

    marker.button.focus();

    expect(marker.list.classList.contains('bpd-marker__list--below')).toBe(false);

    // The longer list has no room above the marker any more.
    height = 160;
    marker.update([ error, warning, info ]);

    expect(marker.isOpen()).toBe(true);
    expect(marker.list.querySelectorAll('li')).toHaveLength(3);
    expect(marker.list.classList.contains('bpd-marker__list--below')).toBe(true);
  });

  it('does not flip when the other side has no room either', () => {
    const marker = mount([ error ], {
      getBoundary: () => ({ left: 0, top: 0, right: 150, bottom: 60 })
    });

    marker.root.getBoundingClientRect = () => ({ left: 100, top: 20, right: 124, bottom: 44, width: 24, height: 24 });
    marker.list.getBoundingClientRect = () => ({ left: 100, top: -60, right: 300, bottom: 20, width: 200, height: 80 });

    marker.button.focus();

    expect(marker.list.className).toBe('bpd-marker__list');
  });

  it('does not flip a list that fits', () => {
    const marker = mount([ error ], {
      getBoundary: () => ({ left: 0, top: 0, right: 600, bottom: 400 })
    });

    marker.root.getBoundingClientRect = () => ({ left: 100, top: 200, right: 124, bottom: 224, width: 24, height: 24 });
    marker.list.getBoundingClientRect = () => ({ left: 100, top: 120, right: 300, bottom: 200, width: 200, height: 80 });

    marker.button.focus();

    expect(marker.list.className).toBe('bpd-marker__list');
  });
});

describe('marker list below the marker', () => {

  const BELOW = 'bpd-marker__list--below';

  // The marker is a square of 24 pixels. The list is measured where its classes
  // put it, like in a browser.
  function mountAt({ left, top, height = 80, width = 200 }, boundary, options = { listSide: 'below' }) {
    const marker = mount([ error ], { getBoundary: () => boundary, ...options });
    const { list, root } = marker;

    root.getBoundingClientRect = () => ({ left, top, right: left + 24, bottom: top + 24, width: 24, height: 24 });
    list.getBoundingClientRect = () => {
      const x = list.classList.contains('bpd-marker__list--end') ? left + 24 - width : left;
      const y = list.classList.contains(BELOW) ? top + 24 : top - height;

      return { left: x, top: y, right: x + width, bottom: y + height, width, height };
    };

    marker.button.focus();

    return marker;
  }

  const canvas = { left: 0, top: 0, right: 600, bottom: 400 };

  it('opens there if there is room', () => {
    expect(mountAt({ left: 100, top: 100 }, canvas).list.classList.contains(BELOW)).toBe(true);
  });

  it('opens there without a boundary', () => {
    expect(mountAt({ left: 100, top: 100 }, null).list.classList.contains(BELOW)).toBe(true);
  });

  it('opens above the marker without the option', () => {
    expect(mountAt({ left: 100, top: 100 }, canvas, {}).list.classList.contains(BELOW)).toBe(false);
  });

  it('opens above when only that side has room', () => {
    expect(mountAt({ left: 100, top: 350 }, canvas).list.classList.contains(BELOW)).toBe(false);
  });

  it('stays below when no side has room', () => {
    expect(mountAt({ left: 100, top: 50 }, { ...canvas, bottom: 90 }).list.classList.contains(BELOW)).toBe(true);
  });

  it('moves back to the inside when the edge of the canvas cuts the marker', () => {
    expect(mountAt({ left: -12, top: 100 }, canvas).list.style.transform).toBe('translateX(12px)');
    expect(mountAt({ left: 588, top: 100 }, canvas).list.style.transform).toBe('translateX(-12px)');
    expect(mountAt({ left: 100, top: 100 }, canvas).list.style.transform).toBe('');
  });

  it('keeps the start of a list that is wider than the canvas', () => {
    expect(mountAt({ left: 50, top: 100 }, { ...canvas, right: 150 }).list.style.transform).toBe('translateX(-50px)');
    expect(mountAt({ left: -12, top: 100 }, { ...canvas, right: 150 }).list.style.transform).toBe('translateX(12px)');
  });

  it('does not follow a marker that is out of sight', () => {
    expect(mountAt({ left: -40, top: 100 }, canvas).list.style.transform).toBe('');
    expect(mountAt({ left: 620, top: 100 }, canvas).list.style.transform).toBe('');
  });
});

describe('helpers', () => {

  it('sortFindings keeps the order within a severity and the input', () => {
    const a = { ...warning, key: 'a' };
    const b = { ...warning, key: 'b' };
    const input = [ info, a, error, b ];

    expect(sortFindings(input).map((finding) => finding.key)).toEqual([ 'synthetic:error', 'a', 'b', 'synthetic:info' ]);
    expect(input[0]).toBe(info);
  });

  it('createSeverityIcon tells the severities apart by shape or glyph', () => {
    const signature = (severity) => {
      const icon = createSeverityIcon(document, severity);

      return [ ...icon.children ].map((node) => `${node.tagName}:${node.getAttribute('class')}`).join('|')
        + [ ...icon.children ].map((node) => node.getAttribute('d') || node.getAttribute('cy')).join(',');
    };

    expect(new Set([ 'error', 'warning', 'info' ].map(signature)).size).toBe(3);
  });
});
