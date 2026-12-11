/** Step 12 smoke: export the real lesson + verify the offline HTML. */
import { openDb } from "../src/storage.js";
import { lessonToMarkdown, lessonToHtml } from "../src/export.js";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const s = openDb();
const rows = s.lessons.list() as { id: string }[];
const les = rows.find((r) => r.id.startsWith("les_"));
if (!les) {
  console.log("[smoke] no lesson to export (generate one first)");
  process.exit(0);
}
const full = s.lessons.get(les.id) as never;
const md = lessonToMarkdown(full as Parameters<typeof lessonToMarkdown>[0]);
const html = lessonToHtml(full as Parameters<typeof lessonToHtml>[0]);
const mdPath = path.join(tmpdir(), "learnsmith-export.md");
const htmlPath = path.join(tmpdir(), "learnsmith-export.html");
await writeFile(mdPath, md, "utf8");
await writeFile(htmlPath, html, "utf8");
console.log(`[smoke] md: ${mdPath} (${md.length} chars)`);
console.log(`[smoke] html: ${htmlPath} (${html.length} chars, external refs: ${/https?:\/\//.test(html)})`);
console.log("[smoke] --- md head ---");
console.log(md.slice(0, 400));
s.close();