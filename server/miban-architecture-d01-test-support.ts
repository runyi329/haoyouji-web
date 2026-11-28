import { readFileSync } from "node:fs";
import ts from "typescript";
import vm from "node:vm";

const patchPath = "/home/ubuntu/miban-platform-architecture-implementation-20261128/D01-integration.patch";
/** Review/execution of the exact proposed shared-file patch IN MEMORY ONLY.
 * With D01_REQUIRE_MOUNTED=1, refuse projected source and require real coordinator wiring. */
export function d01Source(name: string): { source: string; projected: boolean } {
  let source = readFileSync(new URL(name, import.meta.url), "utf8");
  const patch = readFileSync(patchPath, "utf8");
  const section = patch.split(/(?=^--- a\/)/m).find(part => part.startsWith(`--- a/server/${name}\n`));
  if (!section) return { source, projected: false };
  let projected = false;
  let delta = 0;
  let sourceLines = source.split("\n");
  const hunks = Array.from(section.matchAll(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@[^\n]*\n([\s\S]*?)(?=^@@ |$(?![\s\S]))/gm));
  for (const hunk of hunks) {
    const lines = hunk[3].split("\n").filter(line => /^[ +\-]/.test(line));
    const oldLines = lines.filter(line => !line.startsWith("+")).map(line => line.slice(1));
    const newLines = lines.filter(line => !line.startsWith("-")).map(line => line.slice(1));
    const at = Number(hunk[1]) - 1 + delta;
    const oldMatches = sourceLines.slice(at, at + oldLines.length).join("\n") === oldLines.join("\n");
    if (oldMatches) {
      if (process.env.D01_REQUIRE_MOUNTED === "1") throw new Error(`D01 not mounted: ${name}`);
      sourceLines.splice(at, oldLines.length, ...newLines); projected = true;
    } else if (sourceLines.slice(Number(hunk[2]) - 1, Number(hunk[2]) - 1 + newLines.length).join("\n") !== newLines.join("\n"))
      throw new Error(`D01 patch/source conflict: ${name}:${hunk[1]}`);
    delta += newLines.length - oldLines.length;
  }
  source = sourceLines.join("\n");
  return { source, projected };
}
export function d01Functions(source: string, names: string[], scope: Record<string, unknown>): Record<string, any> {
  const ast = ts.createSourceFile("d01-isolated.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const declarations = names.map(name => {
    const statement = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name
      || ts.isVariableStatement(node) && node.declarationList.declarations.some(d => d.name.getText(ast) === name));
    if (!statement) throw new Error(`Missing actual D01 function ${name}`);
    return statement.getText(ast).replace(/^export\s+/, "");
  }).join("\n");
  const js = ts.transpileModule(`${declarations}\n({ ${names.join(",")} });`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
  }).outputText;
  return new vm.Script(js).runInContext(vm.createContext({ ...scope }, {
    codeGeneration: { strings: false, wasm: false },
  }), { timeout: 1000 });
}
export function d01Mutation(source: string, routerName: string, routeName: string, scope: Record<string, unknown>): (params: unknown) => Promise<any> {
  const ast = ts.createSourceFile("d01-root.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const statement = ast.statements.find(node => ts.isVariableStatement(node)
    && node.declarationList.declarations.some(d => d.name.getText(ast) === routerName));
  if (!statement || !ts.isVariableStatement(statement)) throw new Error(`Missing router ${routerName}`);
  const declaration = statement.declarationList.declarations.find(d => d.name.getText(ast) === routerName)!;
  if (!declaration.initializer || !ts.isCallExpression(declaration.initializer)) throw new Error("Invalid router");
  const object = declaration.initializer.arguments[0];
  if (!ts.isObjectLiteralExpression(object)) throw new Error("Invalid router object");
  const property = object.properties.find(p => ts.isPropertyAssignment(p) && p.name.getText(ast) === routeName);
  if (!property || !ts.isPropertyAssignment(property) || !ts.isCallExpression(property.initializer)) throw new Error("Invalid route");
  const handler = property.initializer.arguments[0];
  if (!ts.isArrowFunction(handler)) throw new Error("Missing actual mutation");
  const js = ts.transpileModule(`(${handler.getText(ast)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  return new vm.Script(js).runInContext(vm.createContext({ ...scope }, { codeGeneration: { strings: false, wasm: false } }), { timeout: 1000 });
}
