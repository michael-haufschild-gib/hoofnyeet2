import ts from 'typescript';

// The sandbox exposes a restricted CommonJS loader. It can load Electron,
// but it cannot load a second file or a regular ESM preload.
function checkImports(code) {
  const source = ts.createSourceFile(
    'preload.cjs',
    code,
    ts.ScriptTarget.ES2022,
    true,
  );
  let imports = 0;
  function visit(node) {
    if (ts.isIdentifier(node) && node.text === 'require') {
      const call = node.parent;
      if (
        !ts.isCallExpression(call) ||
        call.expression !== node ||
        call.arguments.length !== 1 ||
        !ts.isStringLiteral(call.arguments[0]) ||
        call.arguments[0].text !== 'electron'
      )
        throw new Error('Unexpected desktop preload dependency.');
      imports++;
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (imports !== 1)
    throw new Error('Desktop preload requires exactly one Electron import.');
}

/** Convert the reviewed module to Electron's single-file sandbox preload. */
export function compilePreload(source) {
  const { outputText, diagnostics } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      newLine: ts.NewLineKind.LineFeed,
    },
    reportDiagnostics: true,
  });
  if (diagnostics?.length) throw new Error('Invalid desktop preload syntax.');
  checkImports(outputText);
  // Sandboxed preloads need no access to Node's module object.
  return '(function (exports) {\n' + outputText + '})({});\n';
}
