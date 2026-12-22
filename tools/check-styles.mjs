#!/usr/bin/env node
//
// Check the stylesheets of the library against the theming rules (K8).
//
// - Every selector is scoped by a class with the prefix `bpd-`. One stylesheet
//   has a list of selectors that may do without. See `FOREIGN_SELECTORS`.
// - A colour is a `--bio-*` token of `@bpmn-io/theme`. A raw colour value is
//   only allowed as the fallback of such a token.
// - Every token has a fallback. The fallback is the value of the installed
//   `@bpmn-io/theme`. The upstream tool `bpmn-io-theme-validate` confirms it.
// - Motion only exists inside `prefers-reduced-motion: no-preference`.
//
// Usage: node tools/check-styles.mjs [stylesheet ...]
// Without an argument it checks every stylesheet under `src/`.
// The exit code is the decision. 0 means conformant, 1 means violations.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const require = createRequire(import.meta.url);

export const CLASS_PREFIX = 'bpd-';

export const TOKEN_PREFIX = '--bio-';

/**
 * Foreign classes that a selector may name. Each one needs a reason.
 * The selector must still contain a `bpd-` class.
 */
export const FOREIGN_CLASSES = Object.freeze({

  // diagram-js wraps a scaled overlay in this box. The open marker list must
  // raise the box, not only the marker inside it. See docs/theming.md.
  'djs-overlay': 'the overlay box of diagram-js',

  // The box of all overlays. An open marker list must lie in front of the context pad
  // and of the controls at the edge of the canvas. See docs/theming.md.
  'djs-overlay-container': 'the box of all overlays of diagram-js',

  // The canvas. It holds the next two, and the box of all overlays.
  'djs-container': 'the canvas of diagram-js',

  // It steps back while a marker list is open. The list then needs no place in front
  // of the logo of bpmn.io, which has the same z-index.
  'djs-context-pad': 'the context pad of diagram-js',

  // It has no z-index of its own. An open marker list must not cover it.
  'djs-direct-editing-parent': 'the box of diagram-js-direct-editing'
});

/**
 * Selectors without a `bpd-` class, per stylesheet. Each file needs an ADR.
 *
 * The list is exact. Another selector in the file fails, and so does an entry
 * that no rule of the file uses. Another file gains nothing from the list.
 *
 * `properties-panel.css` draws a box and an icon at the messages that the
 * properties panel renders. The panel gives them no class of this library. See
 * ADR-0009.
 */
export const FOREIGN_SELECTORS = Object.freeze({
  'src/properties-panel/properties-panel.css': Object.freeze([
    '.bio-properties-panel-entry .bio-properties-panel-error:not(:empty)',
    '.bio-properties-panel-entry .bio-properties-panel-warning:not(:empty)',
    '.bio-properties-panel-entry .bio-properties-panel-info:not(:empty)',
    '.bio-properties-panel-checkbox-entry .bio-properties-panel-error:not(:empty):last-child',
    '.bio-properties-panel-checkbox-entry .bio-properties-panel-warning:not(:empty):last-child',
    '.bio-properties-panel-checkbox-entry .bio-properties-panel-info:not(:empty):last-child',
    '.bio-properties-panel-entry .bio-properties-panel-error .bio-properties-panel-diagnostic-action:not(:hover)',
    '.bio-properties-panel-entry .bio-properties-panel-warning .bio-properties-panel-diagnostic-action:not(:hover)',
    '.bio-properties-panel-entry .bio-properties-panel-info .bio-properties-panel-diagnostic-action:not(:hover)',
    '.bio-properties-panel-entry .bio-properties-panel-error:not(:empty)::before',
    '.bio-properties-panel-entry .bio-properties-panel-warning:not(:empty)::before',
    '.bio-properties-panel-entry .bio-properties-panel-info:not(:empty)::before',
    '.bio-properties-panel-entry .bio-properties-panel-error .bio-properties-panel-diagnostic-icon',
    '.bio-properties-panel-entry .bio-properties-panel-warning .bio-properties-panel-diagnostic-icon',
    '.bio-properties-panel-entry .bio-properties-panel-info .bio-properties-panel-diagnostic-icon'
  ])
});

// At-rules that contain rules.
const GROUPING_AT_RULES = [ 'media', 'supports', 'layer', 'container' ];

// At-rules that act on the whole page.
const GLOBAL_AT_RULES = [ 'import', 'font-face', 'namespace', 'property', 'page', 'counter-style' ];

const COLOUR_FUNCTIONS = [
  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch', 'color', 'color-mix', 'light-dark',
  'linear-gradient', 'radial-gradient', 'conic-gradient'
];

// Keywords that name no colour of their own.
const NEUTRAL_KEYWORDS = [ 'currentcolor', 'transparent', 'inherit', 'initial', 'unset', 'revert', 'none' ];

// CSS system colours. They are the right values in forced colours mode.
const SYSTEM_COLOURS = [
  'accentcolor', 'accentcolortext', 'activetext', 'buttonborder', 'buttonface', 'buttontext', 'canvas',
  'canvastext', 'field', 'fieldtext', 'graytext', 'highlight', 'highlighttext', 'linktext', 'mark', 'marktext',
  'selecteditem', 'selecteditemtext', 'visitedtext'
];

const NAMED_COLOURS = (
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown ' +
  'burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan ' +
  'darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid ' +
  'darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet ' +
  'deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ' +
  'ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki ' +
  'lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow ' +
  'lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray ' +
  'lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine ' +
  'mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise ' +
  'mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab ' +
  'orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru ' +
  'pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen ' +
  'seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle ' +
  'tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
).split(' ');

/**
 * @typedef {Object} Problem
 * @property {string} file
 * @property {number} line
 * @property {string} message
 *
 * @typedef {Object} TokenUse
 * @property {string} token
 * @property {string | null} fallback   the fallback as written, `null` without one
 * @property {number} line
 */

/**
 * The stylesheets of the library.
 *
 * @param {string} [root]
 *
 * @return {string[]} absolute paths
 */
export function findStylesheets(root = ROOT) {
  return readdirSync(resolve(root, 'src'), { recursive: true })
    .filter((file) => String(file).endsWith('.css'))
    .map((file) => resolve(root, 'src', String(file)))
    .sort();
}

/**
 * The selectors without a `bpd-` class that a stylesheet may use.
 *
 * @param {string} path   an absolute path
 *
 * @return {ReadonlyArray<string>}
 */
export function foreignSelectorsOf(path) {
  return FOREIGN_SELECTORS[relative(ROOT, path).replaceAll('\\', '/')] || [];
}

/**
 * Read the tokens of the installed `@bpmn-io/theme`.
 *
 * @return {{ version: string, tokens: Map<string, string> }}
 */
export function loadTheme() {
  const packageFile = require.resolve('@bpmn-io/theme/package.json');
  const css = readFileSync(resolve(dirname(packageFile), 'assets/theme.css'), 'utf8');

  const tokens = new Map();

  for (const [ , name, value ] of stripComments(css).matchAll(/(--bio-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    tokens.set(name, value.trim());
  }

  return { version: JSON.parse(readFileSync(packageFile, 'utf8')).version, tokens };
}

/**
 * Check one stylesheet.
 *
 * @param {string} css
 * @param {Object} [options]
 * @param {string} [options.file]   the name for the problems
 * @param {Map<string, string>} [options.tokens]   the theme tokens. Without them the fallback values are not compared.
 * @param {ReadonlyArray<string>} [options.foreignSelectors]   the selectors that need no `bpd-` class, see `foreignSelectorsOf`
 *
 * @return {{ problems: Problem[], uses: TokenUse[] }}
 */
export function checkStylesheet(css, options = {}) {
  const file = options.file || '<stylesheet>';
  const tokens = options.tokens || null;
  const foreignSelectors = options.foreignSelectors || [];
  const unused = new Set(foreignSelectors);

  /** @type {Problem[]} */
  const problems = [];

  /** @type {TokenUse[]} */
  const uses = [];

  const text = stripComments(css);

  const lineAt = (index) => text.slice(0, index).split('\n').length;
  const problem = (index, message) => problems.push({ file, line: lineAt(index), message });

  walk(0, text.length, { forcedColours: false, motionSafe: false });

  for (const selector of unused) {
    problem(0, `no rule uses the listed exception "${selector}". Remove it from FOREIGN_SELECTORS.`);
  }

  return { problems, uses };

  function walk(start, end, context) {
    let index = start;

    while (index < end) {
      const open = text.indexOf('{', index);
      const semicolon = text.indexOf(';', index);

      // A statement at-rule such as `@import url(x);`.
      if (semicolon !== -1 && semicolon < end && (open === -1 || semicolon < open)) {
        const statement = text.slice(index, semicolon).trim();

        if (statement) {
          checkAtRule(statement, index + leading(text, index));
        }

        index = semicolon + 1;

        continue;
      }

      if (open === -1 || open >= end) {
        break;
      }

      const close = matchingBrace(text, open);
      const preludeStart = index + leading(text, index);
      const prelude = text.slice(index, open).trim();

      if (prelude.startsWith('@')) {
        const name = checkAtRule(prelude, preludeStart);

        if (GROUPING_AT_RULES.includes(name)) {
          walk(open + 1, close, {
            forcedColours: context.forcedColours || /forced-colors\s*:\s*active/.test(prelude),
            motionSafe: context.motionSafe || /prefers-reduced-motion\s*:\s*no-preference/.test(prelude)
          });
        } else if (name === 'keyframes') {
          const keyframes = prelude.replace(/^@keyframes\s+/, '');

          if (!keyframes.startsWith(CLASS_PREFIX)) {
            problem(preludeStart, `the keyframes "${keyframes}" need the prefix "${CLASS_PREFIX}"`);
          }

          for (const frame of blocks(text, open + 1, close)) {
            checkDeclarations(frame.bodyStart, frame.bodyEnd, context);
          }
        }
      } else {
        checkSelectors(prelude, preludeStart);

        if (text.slice(open + 1, close).includes('{')) {
          problem(open, 'nested rules are not supported. Write flat rules.');
        } else {
          checkDeclarations(open + 1, close, context);
        }
      }

      index = close + 1;
    }
  }

  function checkAtRule(prelude, index) {
    const name = /^@([a-z-]+)/i.exec(prelude)?.[1].toLowerCase() || '';

    if (GLOBAL_AT_RULES.includes(name)) {
      problem(index, `@${name} acts on the whole page. A library stylesheet must not use it.`);
    } else if (!GROUPING_AT_RULES.includes(name) && name !== 'keyframes') {
      problem(index, `unknown at-rule @${name}`);
    }

    return name;
  }

  function checkSelectors(prelude, index) {
    for (const selector of splitTopLevel(prelude, ',')) {
      const trimmed = selector.trim();

      if (!trimmed) {
        continue;
      }

      const listed = trimmed.replace(/\s+/g, ' ');

      if (foreignSelectors.includes(listed)) {
        unused.delete(listed);

        continue;
      }

      const bare = trimmed.replace(/\[[^\]]*\]/g, '[]');
      const classes = [ ...bare.matchAll(/\.(-?[A-Za-z_][\w-]*)/g) ].map((match) => match[1]);

      if (/#[A-Za-z_]/.test(bare)) {
        problem(index, `the selector "${trimmed}" uses an ID. Use a class with the prefix "${CLASS_PREFIX}".`);
      }

      if (!isScoped(bare)) {
        problem(index, `the selector "${trimmed}" is global. It needs a class with the prefix "${CLASS_PREFIX}".`);
      }

      for (const compound of siblingsOf(bare)) {
        if (!hasOwnClass(compound)) {
          problem(index, `the selector "${trimmed}" styles the sibling "${compound}" outside the library. ` +
            `It needs a class with the prefix "${CLASS_PREFIX}".`);
        }
      }

      for (const name of classes) {
        if (!name.startsWith(CLASS_PREFIX) && !Object.hasOwn(FOREIGN_CLASSES, name)) {
          problem(index, `the class ".${name}" in "${trimmed}" lacks the prefix "${CLASS_PREFIX}"`);
        }
      }
    }
  }

  function checkDeclarations(start, end, context) {
    let index = start;

    for (const declaration of text.slice(start, end).split(';')) {
      const at = index + leading(text, index);

      index += declaration.length + 1;

      const colon = declaration.indexOf(':');

      if (colon === -1) {
        continue;
      }

      const property = declaration.slice(0, colon).trim().toLowerCase();
      const value = declaration.slice(colon + 1).trim();

      if (property.startsWith('--') && !property.startsWith(`--${CLASS_PREFIX}`)) {
        problem(at, `the stylesheet declares "${property}". Own custom properties need the prefix "--${CLASS_PREFIX}". ` +
          'Theme tokens are read, never declared.');
      }

      if (/^(animation|transition)(-|$)/.test(property) && !context.motionSafe && !/^(none|0s)$/.test(value)) {
        problem(at, `"${property}" must sit inside "@media (prefers-reduced-motion: no-preference)"`);
      }

      // Generated content is text that no `translate` call can reach.
      if (property === 'content' && /\p{L}/u.test(stringsOf(value))) {
        problem(at, `"content" holds the text ${value}. A user-facing text must pass through translate, not through a stylesheet.`);
      }

      checkValue(property, value, at, context);
    }
  }

  function checkValue(property, value, at, context) {
    const { rest, vars } = extractVars(value);

    for (const use of vars) {
      checkVar(use, at);
    }

    for (const colour of rawColours(rest, context)) {
      problem(at, `raw colour "${colour}" in "${property}". Use a ${TOKEN_PREFIX}* token with a fallback.`);
    }
  }

  function checkVar({ name, fallback }, at) {
    if (name.startsWith(`--${CLASS_PREFIX}`)) {
      if (fallback !== null) {
        checkValue(name, fallback, at, { forcedColours: false });
      }

      return;
    }

    if (!name.startsWith(TOKEN_PREFIX)) {
      problem(at, `"${name}" is neither a ${TOKEN_PREFIX}* token nor an own --${CLASS_PREFIX}* property`);

      return;
    }

    uses.push({ token: name, fallback, line: lineAt(at) });

    if (fallback === null) {
      problem(at, `"var(${name})" has no fallback. The stylesheet must work without the theme.`);

      return;
    }

    // A fallback may be another token with its own fallback.
    const inner = extractVars(fallback);

    for (const use of inner.vars) {
      checkVar(use, at);
    }

    if (!tokens) {
      return;
    }

    if (!tokens.has(name)) {
      problem(at, `"${name}" is not a token of @bpmn-io/theme`);

      return;
    }

    const expected = normalize(tokens.get(name));
    const actual = normalize(themeForm(fallback));

    if (expected !== actual) {
      problem(at, `the fallback of "${name}" drifted from the theme. Expected "${tokens.get(name)}", found "${themeForm(fallback)}".`);
    }
  }
}

/**
 * Is the selector scoped by a class with the prefix?
 *
 * A class inside `:not()` scopes nothing: `div:not(.bpd-a)` matches every other
 * `div` of the page. A class inside `:has()` only scopes next to a documented
 * foreign class, as in `.djs-overlay:has(> .bpd-marker--open)`. `:is()` and
 * `:where()` scope if every alternative does.
 *
 * @param {string} selector   one selector without attribute values
 *
 * @return {boolean}
 */
export function isScoped(selector) {
  const { outside, groups } = splitPseudoFunctions(selector);

  if (hasOwnClass(outside)) {
    return true;
  }

  const everyBranch = (group) => splitTopLevel(group.args, ',').every((branch) => isScoped(branch));

  if (groups.some((group) => [ 'is', 'where' ].includes(group.name) && everyBranch(group))) {
    return true;
  }

  const foreign = classesOf(outside).some((name) => Object.hasOwn(FOREIGN_CLASSES, name));

  return foreign && groups.some((group) => group.name === 'has' && everyBranch(group));
}

function classesOf(selector) {
  return [ ...selector.matchAll(/\.(-?[A-Za-z_][\w-]*)/g) ].map((match) => match[1]);
}

function hasOwnClass(selector) {
  return classesOf(selector).some((name) => name.startsWith(CLASS_PREFIX));
}

// The compounds that follow a sibling combinator, outside of pseudo-functions.
function siblingsOf(selector) {
  const { outside } = splitPseudoFunctions(selector);

  return [ ...outside.matchAll(/[~+]\s*([^\s>~+]+)/g) ].map((match) => match[1]);
}

// Split a selector into the part outside of `:name(...)` and the arguments.
function splitPseudoFunctions(selector) {
  const groups = [];

  let outside = '';
  let index = 0;

  while (index < selector.length) {
    const match = /:([a-z-]+)\(/i.exec(selector.slice(index));

    if (!match) {
      outside += selector.slice(index);

      break;
    }

    const open = index + match.index + match[0].length - 1;
    const close = matchingParen(selector, open);

    outside += selector.slice(index, index + match.index);
    groups.push({ name: match[1].toLowerCase(), args: selector.slice(open + 1, close) });

    index = close + 1;
  }

  return { outside, groups };
}

// The contents of the quoted strings of a value.
function stringsOf(value) {
  return [ ...value.matchAll(/"([^"]*)"|'([^']*)'/g) ].map((match) => match[1] ?? match[2]).join(' ');
}

/**
 * The fallback as the theme writes the value: an inner `var()` has no fallback.
 *
 * @param {string} fallback
 *
 * @return {string}
 */
export function themeForm(fallback) {
  const { vars } = extractVars(fallback);

  let result = fallback;

  for (const use of vars) {
    result = result.replace(use.text, `var(${use.name})`);
  }

  return result.trim();
}

/**
 * Find the raw colour values of a declaration value. `var()` calls are
 * expected to be removed before.
 *
 * @param {string} value
 * @param {{ forcedColours?: boolean }} [context]
 *
 * @return {string[]}
 */
export function rawColours(value, context = {}) {
  const found = [];

  const plain = value
    .replace(/url\([^)]*\)/gi, ' ')
    .replace(/"[^"]*"|'[^']*'/g, ' ');

  for (const [ hex ] of plain.matchAll(/#[0-9a-f]{3,8}\b/gi)) {
    found.push(hex);
  }

  for (const [ , name ] of plain.matchAll(/(?<![\w-])([a-z-]+)\(/gi)) {
    if (COLOUR_FUNCTIONS.includes(name.toLowerCase())) {
      found.push(`${name}()`);
    }
  }

  for (const [ word ] of plain.matchAll(/(?<![\w#.-])-?[a-z_][\w-]*(?![\w(-])/gi)) {
    const keyword = word.toLowerCase();

    if (NEUTRAL_KEYWORDS.includes(keyword)) {
      continue;
    }

    if (NAMED_COLOURS.includes(keyword) || (SYSTEM_COLOURS.includes(keyword) && !context.forcedColours)) {
      found.push(word);
    }
  }

  return found;
}

/**
 * Split a value into its top-level `var()` calls and the rest.
 *
 * @param {string} value
 *
 * @return {{ rest: string, vars: Array<{ name: string, fallback: string | null, text: string }> }}
 */
export function extractVars(value) {
  const vars = [];

  let rest = '';
  let index = 0;

  while (index < value.length) {
    const start = value.slice(index).search(/(?<![\w-])var\(/i);

    if (start === -1) {
      rest += value.slice(index);

      break;
    }

    const open = index + start + 3;
    const close = matchingParen(value, open);
    const inner = value.slice(open + 1, close);
    const comma = inner.indexOf(',');

    rest += `${value.slice(index, index + start)} `;

    vars.push({
      name: (comma === -1 ? inner : inner.slice(0, comma)).trim(),
      fallback: comma === -1 ? null : inner.slice(comma + 1).trim(),
      text: value.slice(index + start, close + 1)
    });

    index = close + 1;
  }

  return { rest, vars };
}

/**
 * Run the upstream tool `bpmn-io-theme-validate` on the fallback values.
 *
 * The tool reads tokens from a `.bio-theme-parent` block. The library has no
 * such block, see ADR-0006. So this function writes the fallbacks into a
 * temporary stylesheet with that block and validates it.
 *
 * @param {TokenUse[]} uses
 *
 * @return {{ ok: boolean, output: string }}
 */
export function validateWithUpstream(uses) {
  const packageFile = require.resolve('@bpmn-io/theme/package.json');
  const bin = JSON.parse(readFileSync(packageFile, 'utf8')).bin['bpmn-io-theme-validate'];

  // One block per distinct pair. The tool only reads the first value of a
  // token in a block.
  const pairs = new Set(
    uses.filter((use) => use.fallback !== null).map((use) => `${use.token}: ${themeForm(use.fallback)};`)
  );

  const directory = mkdtempSync(join(tmpdir(), 'bpd-theme-'));
  const file = join(directory, 'fallbacks.css');

  try {
    writeFileSync(file, [ ...pairs ].map((pair) => `.bio-theme-parent {\n  ${pair}\n}\n`).join('\n'));

    const result = spawnSync(process.execPath, [ resolve(dirname(packageFile), bin), file ], { encoding: 'utf8' });

    return {
      ok: result.status === 0,
      output: `${result.stdout || ''}${result.stderr || ''}`.replaceAll(file, 'fallbacks').trim()
    };
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

// Replace comments by spaces. Line numbers stay intact.
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
}

function normalize(value) {
  return value.replace(/\s+/g, ' ').replace(/\s*([(),])\s*/g, '$1').trim();
}

function leading(text, index) {
  return /^\s*/.exec(text.slice(index))[0].length;
}

function matchingBrace(text, open) {
  return matching(text, open, '{', '}');
}

function matchingParen(text, open) {
  return matching(text, open, '(', ')');
}

function matching(text, open, opening, closing) {
  let depth = 0;

  for (let index = open; index < text.length; index++) {
    if (text[index] === opening) {
      depth++;
    } else if (text[index] === closing && --depth === 0) {
      return index;
    }
  }

  return text.length;
}

function blocks(text, start, end) {
  const result = [];

  let index = start;

  while (index < end) {
    const open = text.indexOf('{', index);

    if (open === -1 || open >= end) {
      break;
    }

    const close = matchingBrace(text, open);

    result.push({ bodyStart: open + 1, bodyEnd: close });
    index = close + 1;
  }

  return result;
}

function splitTopLevel(text, separator) {
  const parts = [];

  let depth = 0;
  let current = '';

  for (const character of text) {
    if (character === '(' || character === '[') {
      depth++;
    } else if (character === ')' || character === ']') {
      depth--;
    }

    if (character === separator && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += character;
    }
  }

  parts.push(current);

  return parts;
}

function main(argv) {
  const files = argv.slice(2).map((file) => resolve(file));
  const stylesheets = files.length ? files : findStylesheets();

  if (!stylesheets.length) {
    console.error('no stylesheet found');

    return 1;
  }

  const theme = loadTheme();

  /** @type {Problem[]} */
  const problems = [];

  /** @type {TokenUse[]} */
  const uses = [];

  for (const stylesheet of stylesheets) {
    let css;

    try {
      css = readFileSync(stylesheet, 'utf8');
    } catch (error) {
      console.error(`cannot read ${stylesheet}: ${error.message}`);

      return 1;
    }

    const result = checkStylesheet(css, {
      file: relative(process.cwd(), stylesheet),
      tokens: theme.tokens,
      foreignSelectors: foreignSelectorsOf(stylesheet)
    });

    problems.push(...result.problems);
    uses.push(...result.uses);
  }

  for (const { file, line, message } of problems) {
    console.error(`${file}:${line}  ${message}`);
  }

  const upstream = validateWithUpstream(uses);

  if (!upstream.ok) {
    console.error(`bpmn-io-theme-validate rejects the fallback values:\n${upstream.output}`);
  }

  if (problems.length || !upstream.ok) {
    console.error(`\n${problems.length + (upstream.ok ? 0 : 1)} problem(s) found`);

    return 1;
  }

  console.log(
    `${stylesheets.length} stylesheet(s) OK. ${new Set(uses.map((use) => use.token)).size} tokens ` +
    `match @bpmn-io/theme ${theme.version}.`
  );

  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv);
}
