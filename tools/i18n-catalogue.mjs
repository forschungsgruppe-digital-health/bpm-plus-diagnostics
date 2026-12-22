// The catalogue of every user-facing text of the library.
//
// Each module keeps its own texts next to its code. This file collects them.
// The English text is the key of a translation.
//
// The command line is `tools/check-i18n.mjs`.
import { BPMNLINT_TEXTS } from '../src/bpmnlint/texts.js';
import * as canvas from '../src/canvas/texts.js';
import * as findingsList from '../src/findings-list/texts.js';
import { HOST_TEXTS } from '../src/host/translate.js';
import { IMPORT_TEXTS } from '../src/import/texts.js';
import { PANEL_TEXTS } from '../src/properties-panel/texts.js';

/**
 * The pairs of templates that count something. The first template is the form
 * for exactly one. The second is the form for every other number. Both get
 * the replacement `count`.
 *
 * @type {ReadonlyArray<readonly [ string, string ]>}
 */
export const PLURAL_PAIRS = Object.freeze(unique([
  ...Object.values(canvas.COUNT_TEMPLATES),
  ...Object.values(findingsList.COUNT_TEMPLATES),
  [ findingsList.TEXTS.COUNT_ONE, findingsList.TEXTS.COUNT_MANY ],
  [ findingsList.TEXTS.COUNT_FILTERED_ONE, findingsList.TEXTS.COUNT_FILTERED_MANY ],
  [ IMPORT_TEXTS.FINISHED_ONE, IMPORT_TEXTS.FINISHED_MANY ]
]));

/**
 * The keys per subpath export.
 *
 * @type {Readonly<Record<string, ReadonlyArray<string>>>}
 */
export const KEYS_BY_SUBPATH = Object.freeze({
  './canvas': keysOf(canvas.COUNT_TEMPLATES, canvas.SEVERITY_NAMES, canvas.COUNTER_TEXTS),
  './findings-list': keysOf(findingsList.TEXTS, findingsList.COUNT_TEMPLATES, findingsList.SEVERITY_NAMES),
  './host': keysOf(HOST_TEXTS),
  './import': keysOf(IMPORT_TEXTS),
  './bpmnlint': keysOf(BPMNLINT_TEXTS),
  './properties-panel': keysOf(PANEL_TEXTS)
});

/**
 * Every key once, in a stable order.
 *
 * @type {ReadonlyArray<string>}
 */
export const KEYS = Object.freeze([ ...new Set(Object.values(KEYS_BY_SUBPATH).flat()) ]);

/**
 * The `{name}` placeholders of a template, sorted.
 *
 * @param {string} template
 *
 * @return {string[]}
 */
export function placeholdersOf(template) {
  return [ ...new Set([ ...String(template).matchAll(/{([^}]+)}/g) ].map((match) => match[1])) ].sort();
}

/**
 * Check a translation against the catalogue.
 *
 * A value is a text or an object with one text per plural category of
 * `Intl.PluralRules`. An object needs the category `other`.
 *
 * @param {Record<string, unknown>} translations   English text to translated text
 *
 * @return {string[]} problems, empty if the translation is complete
 */
export function checkTranslation(translations) {
  const problems = [];

  if (!translations || typeof translations !== 'object') {
    return [ 'the translation must be an object that maps the English text to the translated text' ];
  }

  for (const key of KEYS) {
    if (!Object.hasOwn(translations, key)) {
      problems.push(`missing key ${JSON.stringify(key)}`);

      continue;
    }

    const value = translations[key];
    const forms = typeof value === 'string' ? { other: value } : value;

    if (!forms || typeof forms !== 'object' || typeof forms.other !== 'string') {
      problems.push(`${JSON.stringify(key)} must be a text or an object with the plural category "other"`);

      continue;
    }

    for (const [ category, text ] of Object.entries(forms)) {
      if (typeof text !== 'string' || !text.trim()) {
        problems.push(`${JSON.stringify(key)} has an empty text for "${category}"`);

        continue;
      }

      const expected = placeholdersOf(key);
      const unknown = placeholdersOf(text).filter((name) => !expected.includes(name));
      const missing = expected.filter((name) => !placeholdersOf(text).includes(name));

      if (unknown.length) {
        problems.push(`${JSON.stringify(key)} uses the unknown placeholder {${unknown.join('}, {')}}`);
      }

      // A plural form may spell the number out, as in "one error".
      if (missing.length && typeof value === 'string') {
        problems.push(`${JSON.stringify(key)} lacks the placeholder {${missing.join('}, {')}}`);
      }
    }
  }

  for (const key of Object.keys(translations)) {
    if (!KEYS.includes(key)) {
      problems.push(`unknown key ${JSON.stringify(key)}`);
    }
  }

  return problems;
}

// Two modules may share a pair. It is listed once.
function unique(pairs) {
  const seen = new Map();

  for (const [ one, other ] of pairs) {
    seen.set(`${one}\n${other}`, Object.freeze([ one, other ]));
  }

  return [ ...seen.values() ];
}

function keysOf(...groups) {
  return Object.freeze([ ...new Set(groups.flatMap((group) => Object.values(group).flat())) ]);
}
