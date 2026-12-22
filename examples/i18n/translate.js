/**
 * Example: a `translate` function for bpm-plus-diagnostics and its diagram-js
 * module.
 *
 * It replaces the `translate` service of diagram-js. That is the documented
 * extension point of bpmn-js and dmn-js. It patches nothing.
 *
 * A text without a translation stays English. So the texts of bpmn-js itself
 * and the messages of lint rules still appear.
 *
 * This file is an example. It imports nothing.
 */

/**
 * @typedef {string | Partial<Record<Intl.LDMLPluralRule, string>>} Translation
 *
 * @typedef {(template: string, replacements?: Record<string, unknown>) => string} Translate
 */

/**
 * Create a `translate` function from a map of translations.
 *
 * A translation is a text or an object with one text per plural category, for
 * example `{ one: '…', few: '…', many: '…', other: '…' }`. The category comes
 * from `Intl.PluralRules` for the locale and the replacement `count`. The
 * library passes `count` with every text that counts something.
 *
 * @param {Record<string, Translation>} translations   English text to translation
 * @param {Object} [options]
 * @param {string} [options.locale]   needed for plural categories, for example `'pl'`
 *
 * @return {Translate}
 */
export function createTranslate(translations, options = {}) {
  const rules = options.locale ? new Intl.PluralRules(options.locale) : null;

  return function translate(template, replacements) {
    const values = replacements || {};

    let text = Object.hasOwn(translations, template) ? translations[template] : template;

    if (text && typeof text === 'object') {
      const count = Number(values.count);
      const category = rules && Number.isFinite(count) ? rules.select(count) : 'other';

      text = text[category] ?? text.other ?? template;
    }

    // Unlike the default of diagram-js this keeps the number 0.
    return String(text).replace(/{([^}]+)}/g, (match, name) => (
      Object.hasOwn(values, name) ? String(values[name]) : match
    ));
  };
}

/**
 * Create a diagram-js module that provides the translation.
 *
 * ```js
 * import de from './de.js';
 *
 * new BpmnModeler({
 *   additionalModules: [ createTranslateModule(de, { locale: 'de' }) ]
 * });
 * ```
 *
 * @param {Record<string, Translation>} translations
 * @param {{ locale?: string }} [options]
 *
 * @return {{ translate: [ 'value', Translate ] }}
 */
export function createTranslateModule(translations, options) {
  return {
    translate: [ 'value', createTranslate(translations, options) ]
  };
}
