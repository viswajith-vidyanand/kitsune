/**
 * TutorChat — ported from the owner's tutor_chat mockup: conversation column +
 * source inspector, citation chips, composer. Grounded answering lands in
 * Step 11 (the endpoint); the copy is wired for it now.
 */
import { useState } from "react";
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
  const teacher = useTeacherEvents();
  const lesson = useAsync(() => (lessonId ? engine.lesson(lessonId) : Promise.resolve(null)), [lessonId]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages((m) => [...m, { role: "you", text }]);
    setDraft("");
    // Step 11 will POST /api/tutor/chat; until then the teacher answers locally-free
    setMessages((m) => [
      ...m,
      {
        role: "teacher",
        text: teacher?.text ?? "Grounded answers with citations arrive with the tutor milestone — for now ask me during class.",
        citations: []
      }
    ]);
  };

  const scenes = (lesson.data?.lesson.dsl?.modules ?? []).flatMap((m: { scenes: { id: string; title: string }[] }) => m.scenes ?? []) as { id: string; title: string }[];

  return (
    <main className="flex-1 p-gutter-lg max-w-6xl mx-auto w-full flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Tutor Chat</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {lessonId ? `Grounded in ${lesson.data?.lesson.title ?? "this classroom"} (${scenes.length} scenes).` : "Open a classroom to ground the chat in its material."}
          </p>
        </div>
        <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
          Citations Active
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-gutter-lg flex-1">
        <section aria-label="Conversation" className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md min-h-[420px]">
          <div className="flex flex-col gap-gutter-md">
            {messages.length === 0 && (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ask anything from this classroom — “why does a clamper not change the peak-to-peak value?” — and you'll get the answer with the source slide cited.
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
                    {c}
                  </span>
                ))}
              </div>
            ))}
          </div>

          <form
            className="flex gap-gutter-sm"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <input
              className="flex-1 rounded p-gutter-sm"
              placeholder="Ask your teacher…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              style={{ background: "var(--color-light-surface-container)", border: "none", color: "inherit" }}
            />
            <button className="chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }}>
              Send
            </button>
          </form>
        </section>

        <aside className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
          <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Sources in this classroom</p>
          {scenes.slice(0, 12).map((s) => (
            <div key={s.id} className="flex items-center gap-gutter-xs">
              <span className="material-symbols-outlined text-label-sm" aria-hidden="true" style={{ color: "var(--color-sage)" }}>
                description
              </span>
              <span className="font-mono text-mono-sm truncate">{s.title}</span>
            </div>
          ))}
          {scenes.length === 0 && <p className="font-mono text-mono-sm">(none loaded)</p>}
        </aside>
      </div>
    </main>
  );
}