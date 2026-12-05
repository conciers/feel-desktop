import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { createHash } from "node:crypto";
const file = "apps/desktop/renderer/languages/locales/en.json";
const en = JSON.parse(fs.readFileSync(file, "utf8"));
const attrs = new Set(["title", "placeholder", "aria-label", "alt"]);
let count = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (name !== path.join("src", "languages")) walk(name);
      continue;
    }
    if (!name.endsWith(".tsx") || name.includes(".test.")) continue;
    let source = fs.readFileSync(name, "utf8");
    const ast = ts.createSourceFile(
      name,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const edits = [],
      owners = new Set();
    function component(node) {
      for (let parent = node.parent; parent; parent = parent.parent) {
        if (
          (ts.isFunctionDeclaration(parent) ||
            ts.isFunctionExpression(parent) ||
            ts.isArrowFunction(parent)) &&
          parent.body &&
          ts.isBlock(parent.body)
        ) {
          const name =
            parent.name?.text ??
            (ts.isVariableDeclaration(parent.parent)
              ? parent.parent.name.getText(ast)
              : "");
          if (/^[A-Z]/.test(name)) return parent;
        }
      }
    }
    function label(node, attribute = false) {
      if (
        !ts.isStringLiteral(node) ||
        !/[a-zA-Z]{2}/.test(node.text) ||
        /^(Feel|YouTube|Spotify|Discord|https?:|\/)/.test(node.text)
      )
        return;
      const owner = component(node);
      if (!owner) return;
      const key = createHash("sha1")
        .update(node.text)
        .digest("hex")
        .slice(0, 12);
      en.ui[key] = node.text;
      edits.push({
        start: node.getStart(ast),
        end: node.end,
        value: attribute
          ? `{uiLabel(${JSON.stringify(node.text)})}`
          : `uiLabel(${JSON.stringify(node.text)})`,
      });
      owners.add(owner);
    }
    function rendered(node) {
      if (ts.isStringLiteral(node)) label(node);
      else if (ts.isConditionalExpression(node)) {
        rendered(node.whenTrue);
        rendered(node.whenFalse);
      } else if (
        ts.isBinaryExpression(node) &&
        [
          ts.SyntaxKind.BarBarToken,
          ts.SyntaxKind.QuestionQuestionToken,
          ts.SyntaxKind.AmpersandAmpersandToken,
        ].includes(node.operatorToken.kind)
      )
        rendered(node.right);
      else if (ts.isParenthesizedExpression(node)) rendered(node.expression);
    }
    function visit(node) {
      if (
        ts.isJsxAttribute(node) &&
        attrs.has(node.name.getText(ast)) &&
        node.initializer
      )
        label(node.initializer, true);
      if (
        ts.isJsxExpression(node) &&
        node.expression &&
        !ts.isJsxAttribute(node.parent)
      )
        rendered(node.expression);
      ts.forEachChild(node, visit);
    }
    visit(ast);
    if (!edits.length) continue;
    for (const owner of owners)
      edits.push({
        start: owner.body.getStart(ast) + 1,
        end: owner.body.getStart(ast) + 1,
        value: "\n const uiLabel = useUiLabel();\n",
      });
    edits.sort((a, b) => b.start - a.start);
    for (const edit of edits)
      source =
        source.slice(0, edit.start) + edit.value + source.slice(edit.end);
    source = 'import { useUiLabel } from "@/languages/UiText";\n' + source;
    fs.writeFileSync(name, source);
    count++;
  }
}
walk("src");
fs.writeFileSync(file, JSON.stringify(en, null, 2) + "\n");
console.log(
  `Localized labels in ${count} files (${Object.keys(en.ui).length} total labels).`,
);
