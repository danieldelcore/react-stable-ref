import ts from 'typescript';
import { resolve } from 'node:path';

// Use the public declaration files emitted by the same build as npm pack.
export function readApi(pkg) {
    const modules = Object.entries(pkg.exports).map(([entry, file]) => ({
        specifier: pkg.name + entry.slice(1),
        file: resolve('..', file.replace(/\.js$/, '.d.ts')),
    }));
    const program = ts.createProgram(
        modules.map((m) => m.file),
        { module: ts.ModuleKind.NodeNext, strict: true, skipLibCheck: true },
    );
    const checker = program.getTypeChecker();
    const print = ts.createPrinter({ removeComments: true });
    const declaration = (node) =>
        print
            .printNode(ts.EmitHint.Unspecified, node, node.getSourceFile())
            .replace(/^(?:export |default |declare )+/, '');
    return modules.map(({ specifier, file }) => {
        const module = checker.getSymbolAtLocation(program.getSourceFile(file));
        const entries = checker
            .getExportsOfModule(module)
            .map((symbol) => {
                const target =
                    symbol.flags & ts.SymbolFlags.Alias
                        ? checker.getAliasedSymbol(symbol)
                        : symbol;
                const node = target.declarations[0];
                const statement = ts.isVariableDeclaration(node)
                    ? node.parent.parent
                    : node;
                const summary = ts.displayPartsToString(
                    target.getDocumentationComment(checker),
                );
                if (!summary)
                    throw new Error(
                        'Missing JSDoc for ' + symbol.name + ' in ' + specifier,
                    );
                const tags = ts.getJSDocTags(statement).map((t) => ({
                    title: t.name?.getText() ?? t.tagName.text,
                    detail: ts.getTextOfJSDocComment(t.comment) ?? '',
                }));
                let signature = declaration(statement);
                // Include unexported option types referenced by a declaration.
                for (const sibling of node.getSourceFile().statements) {
                    if (
                        ts.isTypeAliasDeclaration(sibling) &&
                        !sibling.modifiers?.some(
                            (m) => m.kind === ts.SyntaxKind.ExportKeyword,
                        ) &&
                        new RegExp('\\b' + sibling.name.text + '\\b').test(
                            signature,
                        )
                    )
                        signature += '\n\n' + declaration(sibling);
                }
                return {
                    name: symbol.name,
                    summary,
                    tags,
                    signature,
                    type: !(target.flags & ts.SymbolFlags.Value),
                };
            })
            .sort(
                (a, b) =>
                    Number(a.type) - Number(b.type) ||
                    a.name.localeCompare(b.name),
            );
        return { specifier, entries };
    });
}
