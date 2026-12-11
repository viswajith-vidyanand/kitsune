/**
 * TutorChat — ported from the owner's tutor_chat mockup: conversation column +
 * source inspector, citation chips, composer. Answers are grounded: the engine
 * retrieves the closest chunks from your ingested materials (BM25) and returns
 * citations — never a guess from the model's weights.
 */
import { useEffect, useState } from "react";
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";

interface Message {
  role: "you" | "teacher";
  text: string;
  citations?: string[];
}

export function TutorChat({ lessonId }: { lessonId: string | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const teacher = useTeacherEvents();
  const lesson = useAsync(() => (lessonId ? engine.lesson(lessonId) : Promise.resolve(null)), [lessonId]);
  const docs = useAsync(() => engine.documents(), []);

  const sources = (docs.data ?? []).filter((d) => !d.error && (d.textChars ?? 0) > 0);

  // the teacher's live line, mirrored into the chat when it changes mid-answer
  useEffect(() => {
    if (!asking) return;
    setMessages((m) => {
      const last = m[m.length - 1];
      if (!last || last.role !== "teacher") return m;
      return [...m.slice(0, -1), { ...last, text: teacher?.text ?? last.text }];
    });
  }, [teacher?.text, asking]);

  const send = async () => {
    const text = draft.trim();
    if (!text || asking) return;
    setMessages((m) => [...m, { role: "you", text }]);
    setDraft("");
    setAsking(true);
    try {
      const r = await engine.tutorChat(text, sources.map((s) => s.id));
      setMessages((m) => [
        ...m,
        {
          role: "teacher",
          text: r.answer,
          citations: r.citations.map((c) => `${c.documentId}: ${c.snippet}`)
        }
      ]);
    } catch (e) {
      setMessages((m) => [
        ...m,
        { role: "teacher", text: `I couldn't reach the engine: ${e instanceof Error ? e.message : String(e)}` }
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <main className="flex-1 p-gutter-lg max-w-6xl mx-auto w-full flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Tutor Chat</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {lessonId && lesson.data
              ? `Grounded in ${lesson.data.title} and ${sources.length} source document${sources.length === 1 ? "" : "s"}.`
              : `Grounded in ${sources.length} source document${sources.length === 1 ? "" : "s"} — every answer cites its chunk.`}
          </p>
        </div>
        <span className="font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
          {sources.length > 0 ? "Citations Active" : "Add material first"}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-gutter-lg flex-1">
        <section aria-label="Conversation" className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md min-h-[420px]">
          <div className="flex flex-col gap-gutter-md">
            {messages.length === 0 && (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ask anything from your materials — “why does a clamper not change the peak-to-peak value?” — and you'll get the answer with the source chunk cited.
              </p>
            )}
            {messages.map((m, i) => (
              <div
                key={i}
                className={m.role === "you" ? "self-end max-w-md px-gutter-md py-gutter-sm rounded-lg" : "self-start max-w-md px-gutter-md py-gutter-sm rounded-lg"}
                style={{
                  background: m.role === "you" ? "var(--color-fox)" : "var(--color-light-surface-container)",
                  color: m.role === "you" ? "#fff" : "inherit"
                }}
              >
                <p className="font-body text-body-md">{m.text}</p>
                {m.citations?.map((c) => (
                  <span key={c} className="mr-1 mt-1 inline-block font-mono text-mono-sm px-gutter-xs rounded-full" style={{ background: "rgba(0,0,0,.12)" }}>
                    {c.slice(0, 90)}
                  </span>
                ))}
              </div>
            ))}
            {asking && <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">searching your materials…</p>}
          </div>

          <form
            className="flex gap-gutter-sm"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <input
              className="flex-1 rounded p-gutter-sm"
              placeholder="Ask your teacher…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={asking}
              style={{ background: "var(--color-light-surface-container)", border: "none", color: "inherit" }}
            />
            <button className="chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }} disabled={asking}>
              {asking ? "Thinking…" : "Send"}
            </button>
          </form>
        </section>

        <aside className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
          <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Sources in this classroom</p>
          {sources.map((d) => (
            <div key={d.id} className="flex items-center gap-gutter-xs">
              <span className="material-symbols-outlined text-label-sm" aria-hidden="true" style={{ color: d.needsOcr ? "var(--color-honey)" : "var(--color-sage)" }}>
                {d.needsOcr ? "image" : "description"}
              </span>
              <span className="font-mono text-mono-sm truncate">{d.originalName}</span>
              <span className="font-mono text-mono-sm ml-auto text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {d.textChars ? `${Math.round(d.textChars / 1000)}k` : "—"}
              </span>
            </div>
          ))}
          {sources.length === 0 && <p className="font-mono text-mono-sm">(nothing ingested yet — add material in New Classroom)</p>}
        </aside>
      </div>
    </main>
  );
}