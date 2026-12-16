/**
 * `kiln/hot-no-alloc`: a function whose TSDoc carries `@hot` runs every tick
 * or frame, so its body must not allocate. Each allocation is garbage the
 * collector reclaims in a pause the player sees as a dropped frame, and a hot
 * path called 60 times a second turns one object per call into thousands per
 * minute.
 *
 * Reported inside a hot function (its parameters and body, not the bodies of
 * functions nested in it, which are reported once as closures): `new`, object
 * and array literals, template literals, closures, spread, and calls to
 * `.map`, `.filter` and `.slice`.
 */

import { eachChild, functionNameOf, isFunctionNode } from './helpers.js';

const HOT_TAG = /(?:^|\s)@hot(?:\s|$)/;

const ALLOCATING_METHODS = new Set(['map', 'filter', 'slice']);

const ALLOCATIONS = new Map([
  ['NewExpression', '`new`'],
  ['ObjectExpression', 'an object literal'],
  ['ArrayExpression', 'an array literal'],
  ['TemplateLiteral', 'a template literal'],
  ['SpreadElement', 'a spread'],
  ['FunctionExpression', 'a closure'],
  ['ArrowFunctionExpression', 'a closure'],
  ['FunctionDeclaration', 'a closure'],
]);

/** The node whose leading docblock documents the function. */
function documentedNode(node) {
  const parent = node.parent;
  if (
    ['MethodDefinition', 'PropertyDefinition', 'Property'].includes(
      parent?.type,
    )
  )
    return parent;
  if (parent?.type === 'VariableDeclarator') return exported(parent.parent);
  if (node.type === 'FunctionDeclaration') return exported(node);
  return null;
}

/** The export statement wrapping a declaration, or the declaration itself. */
function exported(node) {
  const parent = node?.parent;
  if (
    parent?.type === 'ExportNamedDeclaration' ||
    parent?.type === 'ExportDefaultDeclaration'
  )
    return parent;
  return node;
}

/** True when the docblock right before the function's declaration has `@hot`. */
function isHot(sourceCode, node) {
  const target = documentedNode(node);
  if (!target) return false;
  const docblock = sourceCode
    .getCommentsBefore(target)
    .findLast(
      (comment) => comment.type === 'Block' && comment.value.startsWith('*'),
    );
  return docblock !== undefined && HOT_TAG.test(docblock.value);
}

/** What `node` allocates, or null when it allocates nothing. */
function allocationOf(node) {
  if (ALLOCATIONS.has(node.type)) return ALLOCATIONS.get(node.type);
  if (
    node.type !== 'CallExpression' ||
    node.callee?.type !== 'MemberExpression'
  )
    return null;
  const method = node.callee.property?.name;
  return ALLOCATING_METHODS.has(method) ? `\`.${method}()\`` : null;
}

/** Every allocation below `node`, not entering nested functions. */
function allocationsIn(node, found) {
  eachChild(node, (child) => {
    const what = allocationOf(child);
    if (what) found.push({ node: child, what });
    if (!isFunctionNode(child)) allocationsIn(child, found);
  });
  return found;
}

export const hotNoAlloc = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Ban allocation inside functions documented with @hot.',
    },
    schema: [],
    messages: {
      allocates:
        '@hot function "{{name}}" allocates {{what}} on every call. Preallocate it once in the owner (a constructor field, a pool, ' +
        'an out parameter the caller passes) and reuse it; replace .map, .filter and .slice with an index loop writing into a ' +
        'reused array. Remove @hot only if the function really does not run every tick or frame.',
    },
  },
  create(context) {
    const check = (node) => {
      if (!isHot(context.sourceCode, node)) return;
      const name = functionNameOf(node);
      const found = [...node.params, node.body].flatMap((part) =>
        allocationOf(part) ? [{ node: part, what: allocationOf(part) }] : [],
      );
      for (const part of [...node.params, node.body])
        allocationsIn(part, found);
      for (const { node: at, what } of found)
        context.report({
          node: at,
          messageId: 'allocates',
          data: { name, what },
        });
    };
    return {
      FunctionDeclaration: check,
      FunctionExpression: check,
      ArrowFunctionExpression: check,
    };
  },
};
