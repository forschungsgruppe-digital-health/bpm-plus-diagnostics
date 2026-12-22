// The presentation of a severity: one icon geometry and one set of names for
// every display (issue #49).
import { describe, expect, it } from 'vitest';

import * as canvasIcons from '../../../src/canvas/icons.js';
import * as canvas from '../../../src/canvas/index.js';
import * as listIcons from '../../../src/findings-list/icons.js';
import * as findingsList from '../../../src/findings-list/index.js';
import * as listTexts from '../../../src/findings-list/texts.js';
import * as hostIcons from '../../../src/host/icons.js';

const CIRCLE = '<circle cx="12" cy="12" r="10" class="SHAPE"></circle>';

// The markup of every icon, without the class names of the display.
const GEOMETRY = {
  error: [
    CIRCLE,
    '<path d="M12 10 15 7A1.42 1.42 0 0 1 17 9L14 12 17 15A1.42 1.42 0 0 1 15 17',
    'L12 14 9 17A1.42 1.42 0 0 1 7 15L10 12 7 9A1.42 1.42 0 0 1 9 7z" class="GLYPH"></path>'
  ].join(''),
  warning: [
    '<path d="M12 2.5 22.5 21h-21z" class="SHAPE"></path>',
    '<rect x="10.9" y="9" width="2.2" height="6" rx="1" class="GLYPH"></rect>',
    '<circle cx="12" cy="17.6" r="1.3" class="GLYPH"></circle>'
  ].join(''),
  info: [
    CIRCLE,
    '<circle cx="12" cy="7.25" r="1.5" class="GLYPH"></circle>',
    '<rect x="10.75" y="10" width="2.5" height="8" rx="1" class="GLYPH"></rect>'
  ].join('')
};

// The class names are part of the stylesheets.
const DISPLAYS = [
  [ 'canvas', canvasIcons, { root: 'bpd-icon', shape: 'bpd-icon__shape', glyph: 'bpd-icon__glyph' } ],
  [ 'findings list', listIcons, {
    root: 'bpd-list__icon', shape: 'bpd-list__icon-shape', glyph: 'bpd-list__icon-glyph'
  } ],
  [ 'host', hostIcons, {
    root: 'bpd-notice__icon', shape: 'bpd-notice__icon-shape', glyph: 'bpd-notice__icon-glyph'
  } ]
];

describe.each(DISPLAYS)('severity icon of the %s', (name, { createSeverityIcon }, classes) => {

  const markup = (severity) => GEOMETRY[severity]
    .replaceAll('SHAPE', classes.shape)
    .replaceAll('GLYPH', classes.glyph);

  it.each([ 'error', 'warning', 'info' ])('keeps its shape, its glyph and its class names: %s', (severity) => {
    const icon = createSeverityIcon(document, severity);

    expect(icon.namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(icon.getAttribute('class')).toBe(`${classes.root} ${classes.root}--${severity}`);
    expect(icon.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.getAttribute('focusable')).toBe('false');
    expect(icon.innerHTML).toBe(markup(severity));
  });

  it('shows the icon of an info for an unknown severity', () => {
    expect(createSeverityIcon(document, 'hint').innerHTML).toBe(markup('info'));
  });
});

describe('severity texts', () => {

  it('exist once for both displays that export them', () => {
    expect(canvas.SEVERITY_NAMES).toBe(findingsList.SEVERITY_NAMES);
    expect(canvas.severityName).toBe(findingsList.severityName);

    expect(canvas.COUNT_TEMPLATES).toEqual({
      error: [ '{count} error', '{count} errors' ],
      warning: [ '{count} warning', '{count} warnings' ],
      info: [ '{count} info', '{count} infos' ]
    });
  });

  // The counter and the header of a collapsed list say the same. One function
  // builds the text, so there is one set of templates to translate.
  it('describe counts with one function in the counter and in the findings list', () => {
    expect(listTexts.describeSeverityCounts).toBe(canvas.describeSeverityCounts);

    expect(canvas.describeSeverityCounts({ error: 1, warning: 2, info: 0 })).toBe('1 error, 2 warnings');
    expect(canvas.describeSeverityCounts({ info: 5 })).toBe('5 infos');
    expect(canvas.describeSeverityCounts({})).toBe('');
  });
});
