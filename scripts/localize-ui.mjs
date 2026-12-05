import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { createHash } from "node:crypto";

// Extract only static JSX text. User content, song metadata and identifiers are never translated.
const file = "apps/desktop/renderer/languages/locales/en.json";
const en = JSON.parse(fs.readFileSync(file, "utf8"));
en.ui ??= {};
let changed = 0;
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
    const edits = [];
    function visit(node) {
      if (ts.isJsxText(node)) {
        const raw = node.getText(ast);
        const lines = raw.replace(/\r/g, "").split("\n");
        const value = lines
          .map((line, i) => {
            let s = line.replace(/\t/g, " ");
            if (i) s = s.replace(/^ +/, "");
            if (i < lines.length - 1) s = s.replace(/ +$/, "");
            return s;
          })
          .filter(Boolean)
          .join(" ");
        if (/[a-zA-Z]{2}/.test(value) && !/[<>]/.test(value)) {
          const key = createHash("sha1")
            .update(value)
            .digest("hex")
            .slice(0, 12);
          en.ui[key] = value;
          edits.push({
            start: node.pos,
            end: node.end,
            value: `<UiText id="${key}" />`,
          });
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(ast);
    if (!edits.length) continue;
    for (const edit of edits.reverse())
      source =
        source.slice(0, edit.start) + edit.value + source.slice(edit.end);
    source = 'import { UiText } from "@/languages/UiText";\n' + source;
    fs.writeFileSync(name, source);
    changed++;
  }
}
walk("src");
fs.writeFileSync(file, JSON.stringify(en, null, 2) + "\n");
console.log(
  `Localized static labels in ${changed} components; ${Object.keys(en.ui).length} labels.`,
);
