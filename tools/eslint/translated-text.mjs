// ESLint rule: a user-facing text must pass through `translate`.
//
// The rule guards the places where the library puts text in front of a user.
// It reports a text literal that
//
// - is the first argument of a `translate` call. The text belongs into the
//   `texts.js` catalogue of the module, so a translation can cover it.
// - is assigned to a text property of a DOM node, such as `textContent`.
// - is the value of a text attribute, such as `aria-label`.
// - is the text argument of a DOM helper, such as `createElement`.
// - is the `message`, `detail` or `label` of an object, such as a finding.
//
// A text literal is a string or a template literal that contains a letter.
// Punctuation such as ": " is not a text.

const LETTER = /\p{L}/u;

const DEFAULTS = Object.freeze({

  // Names of the translate function, as an identifier or as a member.
  translate: [ 'translate', '_translate' ],

  // Properties of a DOM node that hold text for the user.
  properties: [ 'textContent', 'innerText', 'innerHTML', 'title', 'placeholder', 'alt', 'ariaLabel', 'label' ],

  // Attributes that hold text for the user.
  attributes: [
    'aria-label',
    'aria-description',
    'aria-placeholder',
    'aria-roledescription',
    'aria-valuetext',
    'title',
    'placeholder',
    'alt',
    'label'
  ],

  // DOM methods whose arguments are text.
  methods: [ 'append', 'prepend', 'replaceChildren', 'createTextNode', 'insertAdjacentText' ],

  // Local DOM helpers. The number is the index of the text argument.
  helpers: { createElement: 3, create: 2, setText: 1 },

  // Keys of an object literal that hold text for the user.
  keys: [ 'message', 'detail', 'label' ]
});

/**
 * Does the expression contain a text literal?
 *
 * @param {import('estree').Node | null | undefined} node
 *
 * @return {boolean}
 */
function hasText(node) {
  if (!node) {
    return false;
  }

  switch (node.type) {
  case 'Literal':
    return typeof node.value === 'string' && LETTER.test(node.value);
  case 'TemplateLiteral':
    return node.quasis.some((quasi) => LETTER.test(quasi.value.cooked ?? quasi.value.raw));
  case 'BinaryExpression':
    return node.operator === '+' && (hasText(node.left) || hasText(node.right));
  case 'ConditionalExpression':
    return hasText(node.consequent) || hasText(node.alternate);
  case 'LogicalExpression':
    return hasText(node.left) || hasText(node.right);
  case 'SequenceExpression':
    return hasText(node.expressions.at(-1));
  default:
    return false;
  }
}

function nameOf(node) {
  if (!node) {
    return null;
  }

  if (node.type === 'Identifier' || node.type === 'PrivateIdentifier') {
    return node.name;
  }

  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }

  return null;
}

// The name of the function that a call invokes: `name()` or `object.name()`.
function calleeName(callee) {
  if (callee.type === 'Identifier') {
    return { name: callee.name, member: false };
  }

  if (callee.type === 'MemberExpression') {
    return { name: callee.computed ? nameOf(callee.property.type === 'Literal' ? callee.property : null) : nameOf(callee.property), member: true };
  }

  return { name: null, member: false };
}

/** @type {import('eslint').Rule.RuleModule} */
const rule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'require user-facing texts to pass through the translate service'
    },
    schema: [
      {
        type: 'object',
        additionalProperties: false,
        properties: {
          translate: { type: 'array', items: { type: 'string' } },
          properties: { type: 'array', items: { type: 'string' } },
          attributes: { type: 'array', items: { type: 'string' } },
          methods: { type: 'array', items: { type: 'string' } },
          helpers: { type: 'object', additionalProperties: { type: 'integer', minimum: 0 } },
          keys: { type: 'array', items: { type: 'string' } }
        }
      }
    ],
    messages: {
      catalogue: 'Pass a template of the texts.js catalogue to translate, not a text literal. A translation must be able to cover it.',
      untranslated: 'This text reaches the user without translate ({{sink}}). Add it to the texts.js catalogue and pass it through translate.'
    }
  },

  create(context) {
    const options = { ...DEFAULTS, ...(context.options[0] || {}) };

    const report = (node, sink) => context.report({ node, messageId: 'untranslated', data: { sink } });

    return {
      CallExpression(node) {
        const { name, member } = calleeName(node.callee);

        if (!name) {
          return;
        }

        const args = node.arguments;

        if (options.translate.includes(name)) {
          if (hasText(args[0])) {
            context.report({ node: args[0], messageId: 'catalogue' });
          }

          return;
        }

        if (member && name === 'setAttribute') {
          const attribute = nameOf(args[0]);

          if (attribute && options.attributes.includes(attribute.toLowerCase()) && hasText(args[1])) {
            report(args[1], `attribute ${attribute}`);
          }

          return;
        }

        if (member && options.methods.includes(name)) {
          for (const argument of args) {
            if (hasText(argument)) {
              report(argument, `${name}()`);
            }
          }

          return;
        }

        if (Object.hasOwn(options.helpers, name)) {
          const argument = args[options.helpers[name]];

          if (hasText(argument)) {
            report(argument, `${name}()`);
          }
        }
      },

      AssignmentExpression(node) {
        if (node.left.type !== 'MemberExpression') {
          return;
        }

        const property = node.left.computed
          ? nameOf(node.left.property.type === 'Literal' ? node.left.property : null)
          : nameOf(node.left.property);

        if (property && (options.properties.includes(property) || options.keys.includes(property)) && hasText(node.right)) {
          report(node.right, `property ${property}`);
        }
      },

      Property(node) {
        if (node.parent.type !== 'ObjectExpression' || node.computed) {
          return;
        }

        const key = nameOf(node.key);

        if (key && options.keys.includes(key) && hasText(node.value)) {
          report(node.value, `key ${key}`);
        }
      }
    };
  }
};

export const DEFAULT_OPTIONS = DEFAULTS;

export default {
  meta: { name: 'eslint-plugin-bpd' },
  rules: {
    'translated-text': rule
  }
};
