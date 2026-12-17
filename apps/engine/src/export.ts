/**
 * Lesson export (blueprint Step 12) — Markdown study sheet + self-contained
 * HTML. Pure functions over the lesson DSL so the UI (and tests) can call them
 * without the server.
 */

interface SceneLike {
  id: string;
  type: string;
  title: string;
  content?: {
    canvas?: { elements?: { type: string; text?: string; content?: string }[] };
    questions?: { question: string; options?: string[]; answer: string; analysis?: string }[];
  };
}

interface ModuleLike {
  id: string;
  title: string;
  summary?: string;
  scenes: SceneLike[];
}

interface LessonLike {
  id: string;
  title: string;
  description: string;
  dsl: { modules?: ModuleLike[] };
}

function textOf(scene: SceneLike): string {
  if (scene.content?.questions?.length) {
    return scene.content.questions
      .map(
        (q) =>
          `**Q: ${q.question}**\n${(q.options ?? []).map((o, i) => `- ${String.fromCharCode(65 + i)}. ${o}`).join("\n")}\nAnswer: ${q.answer}${q.analysis ? `\n\n${q.analysis}` : ""}`
      )
      .join("\n\n");
  }
  const canvas = scene.content?.canvas;
  const els = canvas?.elements ?? [];
  const text = els
    .map((e) => e.text ?? e.content ?? "")
    .filter(Boolean)
    .join("\n\n");
  return text || `(${scene.type} scene)`;
}

/** A printable Markdown study sheet. */
export function lessonToMarkdown(lesson: LessonLike): string {
  const mods = lesson.dsl.modules ?? [];
  const lines = [`# ${lesson.title}`, "", lesson.description, ""];
  for (const [i, m] of mods.entries()) {
    lines.push(`## Module ${i + 1}: ${m.title}`);
    if (m.summary) lines.push(`_${m.summary}_`);
    lines.push("");
    for (const s of m.scenes) {
      lines.push(`### ${s.title}`);
      lines.push(textOf(s));
      lines.push("");
    }
  }
  return lines.join("\n");
}

/** A self-contained offline HTML sheet (no network, no fonts from CDN). */
export function lessonToHtml(lesson: LessonLike): string {
  const mods = lesson.dsl.modules ?? [];
  // Every escape MUST actually change the text: lesson content comes from
  // ingested PDFs/PPTX and local-LLM output — not trusted markup — and each
  // replacement here used to be an identity mapping, so the "self-contained
  // offline HTML" export interpolated raw `<script>` straight into the page.
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const body = mods
    .map(
      (m, i) =>
        `<h2>Module ${i + 1}: ${esc(m.title)}</h2>` +
        `<p class=\"muted\">${esc(m.summary ?? "")}</p>` +
        m.scenes.map((s) => `<section><h3>${esc(s.title)}</h3><pre>${esc(textOf(s))}</pre></section>`).join("")
    )
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(lesson.title)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem;color:#251914;background:#fff8f6}
h1{font-size:1.8rem}h2{margin-top:2rem;color:#a23900}.muted{color:#584239}pre{white-space:pre-wrap;font-family:inherit;background:#fff1ec;padding:1rem;border-radius:8px}</style>
</head><body><h1>${esc(lesson.title)}</h1><p>${esc(lesson.description)}</p>${body}</body></html>`;
}