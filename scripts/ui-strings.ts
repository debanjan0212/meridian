/**
 * Builds the list of the app's own text (shared/ui-strings.json): every string literal and JSX text in the
 * client, shared code and functions. /api/translate only translates and caches strings on this list, and
 * /api/photo only serves signed-out visitors for queries on it. `vite build` refreshes the file.
 */
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import ts from "typescript"

const DIRS = ["client/src", "shared", "netlify/functions"]
// Same test as the client's translator, so the list holds exactly what the page can ask for.
const worth = (s: string) => /\p{L}/u.test(s) && s.trim().length > 1 && s.length <= 500

export function uiStrings(root: string): string[] {
  const out = new Set<string>()
  for (const dir of DIRS) {
    for (const file of readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" })) {
      if (!/\.(tsx?|mts)$/.test(file) || /\.(test|d)\.ts$/.test(file)) continue
      // Compiling JSX first gives the text exactly as React renders it: entities decoded, whitespace folded.
      const js = ts.transpileModule(readFileSync(path.join(root, dir, file), "utf8"), {
        fileName: file,
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
      }).outputText
      const visit = (node: ts.Node): void => {
        if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && worth(node.text)) out.add(node.text.trim())
        ts.forEachChild(node, visit)
      }
      visit(ts.createSourceFile("out.js", js, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS))
    }
  }
  return [...out].sort()
}
