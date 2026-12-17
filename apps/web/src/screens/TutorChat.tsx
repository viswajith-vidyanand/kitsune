/**
 * TutorChat — ported 1:1 from the owner's tutor mockup:
 * Conversation column (right user bubbles, left grounded tutor bubbles with
 * clickable citation pills, quick-prompt chips, composer) + Right Sidebar
 * (Fox teacher + typewriter bubble, interactive Source Citation Inspector, and
 * Classroom Sources list). Grounded via BM25 retrieval on /api/tutor/chat.
 */
import { useEffect, useState } from "react";
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import { TeacherSprite, TypewriterText, type FoxState } from "../components/TeacherSprite";

interface CitationItem {
  label: string;
  title: string;
  snippet: string;
}

interface Message {
  role: "you" | "teacher";
  text: string;
  citations?: CitationItem[];
}

export function TutorChat({ lessonId }: { lessonId: string | null }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [attaching, setAttaching] = useState<string | null>(null);
  const [inspected, setInspected] = useState<CitationItem | null>(null);
  const [foxMood, setFoxMood] = useState<FoxState>("pointing");
  const [foxLine, setFoxLine] = useState("“Ask anything—click any citation to inspect!”");
  const teacher = useTeacherEvents();
  const lesson = useAsync(() => (lessonId ? engine.lesson(lessonId) : Promise.resolve(null)), [lessonId]);
  const docs = useAsync(() => engine.documents(), []);

  const sources = (docs.data ?? []).filter((d) => !d.error && (d.textChars ?? 0) > 0);
  const docName = (id: string) => sources.find((s) => s.id === id)?.originalName ?? id;

  useEffect(() => {
    if (!asking || !teacher?.text) return;
    setFoxLine(`“${teacher.text}”`);
  }, [teacher?.text, asking]);

  /** Attach a file into the grounding set — the same ingestion New Classroom uses. */
  const attach = async (files: FileList) => {
    for (const f of Array.from(files)) {
      setAttaching(f.name);
      try {
        // chunked: spreading the whole buffer as arguments overflows the stack
        // on any normal PDF (see NewClassroom for the same pattern)
        const bytes = new Uint8Array(await f.arrayBuffer());
        let b64 = "";
        for (let i = 0; i < bytes.length; i += 0x8000) {
          b64 += btoa(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
        }
        await engine.uploadDocument(f.name, f.type || "application/octet-stream", b64);
        void docs.refresh();
        setMessages((m) => [
          ...m,
          { role: "teacher", text: `Read ${f.name} — it's now part of what I answer from. Ask away.` }
        ]);
      } catch (e) {
        setMessages((m) => [...m, { role: "teacher", text: `Couldn't read ${f.name}: ${e instanceof Error ? e.message : String(e)}` }]);
      } finally {
        setAttaching(null);
      }
    }
  };

  const send = async (override?: string) => {
    const text = (override ?? draft).trim();
    if (!text || asking) return;
    setMessages((m) => [...m, { role: "you", text }]);
    if (!override) setDraft("");
    setAsking(true);
    setFoxMood("thinking");
    setFoxLine("“Checking your classroom sources…”");
    try {
      const r = await engine.tutorChat(
        text,
        sources.map((s) => s.id)
      );
      const cits: CitationItem[] = r.citations.map((c) => ({
        label: `[${docName(c.documentId)} · ${c.chunkId.split("-").pop() ?? "chunk"}]`,
        title: `${docName(c.documentId)} · ${c.chunkId}`,
        snippet: c.snippet
      }));
      setMessages((m) => [...m, { role: "teacher", text: r.answer, citations: cits }]);
      if (cits[0]) setInspected(cits[0]);
      setFoxMood("happy");
      setFoxLine(cits.length ? "“Pulled the exact source passage!”" : "“Checked your sources—add more docs for deeper quotes.”");
    } catch (e) {
      setMessages((m) => [
        ...m,
        { role: "teacher", text: `I couldn’t reach the engine: ${e instanceof Error ? e.message : String(e)}` }
      ]);
      setFoxMood("sad");
      setFoxLine("“Couldn’t reach the local engine just now.”");
    } finally {
      setAsking(false);
    }
  };

  const quickPrompts = sources[0]
    ? [`Summarize ${sources[0].originalName}`, "Give me a quick quiz question from my notes"]
    : ["What topics are in my documents?", "Quiz me on the main concept"];

  return (
    <main className="flex-1 p-gutter-lg max-w-6xl mx-auto w-full flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Tutor Chat</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {lessonId && lesson.data
              ? `Grounded in ${lesson.data.title} (${sources.length} classroom source${sources.length === 1 ? "" : "s"}).`
              : `Grounded in ${sources.length} classroom source${sources.length === 1 ? "" : "s"} — every answer cites its passage.`}
          </p>
        </div>
        <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
          {sources.length > 0 ? "Citations Active" : "Add Material First"}
        </span>
      </div>

      {/* Chat + Source Inspector Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-gutter-lg flex-1">
        {/* Chat Column */}
        <section
          aria-label="Conversation"
          className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-md min-h-[440px]"
        >
          <div className="flex flex-col gap-gutter-md overflow-auto max-h-[520px] pr-gutter-xs">
            {messages.length === 0 && (
              <div className="self-start max-w-lg px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
                <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  Ask anything about your uploaded PDFs, notes, or lectures. I retrieve the exact matching chunks locally and link them for inspection.
                </p>
              </div>
            )}

            {messages.map((m, i) =>
              m.role === "you" ? (
                <div
                  key={i}
                  className="self-end max-w-md px-gutter-md py-gutter-sm rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                >
                  <p className="font-body text-body-md">{m.text}</p>
                </div>
              ) : (
                <div
                  key={i}
                  className="self-start max-w-lg px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-xs"
                >
                  <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{m.text}</p>
                  {m.citations && m.citations.length > 0 && (
                    <div className="flex flex-wrap gap-gutter-xs pt-gutter-xs">
                      {m.citations.map((c, ci) => (
                        <button
                          key={`${c.title}-${ci}`}
                          type="button"
                          onClick={() => {
                            setInspected(c);
                            setFoxMood("pointing");
                            setFoxLine("“Pulled the exact source passage!”");
                          }}
                          className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm hover:opacity-90"
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            )}
            {asking && (
              <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Searching your materials…
              </p>
            )}
          </div>

          {/* Quick Prompts + Input */}
          <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex flex-wrap gap-gutter-xs">
              {quickPrompts.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setDraft(q)}
                  className="px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm border border-light-outline-variant dark:border-dark-outline-variant"
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              className="flex gap-gutter-sm"
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              {/* attach a file straight into the grounding set (their "bring your files").
                  A <label> is not keyboard-operable, and `hidden` removes the
                  input from the a11y tree entirely — so the picker was unreachable
                  for keyboard/AT users. The input stays invisible but focusable
                  (sr-only) and shares the label's target. */}
              <label className="shrink-0 inline-flex">
                <span className="sr-only">Attach a PDF, slide, or notes file</span>
                <input
                  type="file"
                  multiple
                  disabled={attaching !== null}
                  className="sr-only cursor-pointer"
                  onChange={(e) => {
                    if (e.target.files) void attach(e.target.files);
                    e.target.value = ""; // allow re-picking the same file
                  }}
                />
                <span
                  aria-hidden="true"
                  className="px-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant inline-flex items-center cursor-pointer hover:border-light-primary dark:hover:border-dark-primary transition-colors peer-focus-visible:border-light-primary dark:peer-focus-visible:border-dark-primary"
                  title="Attach a PDF, slide, or notes file — it joins the sources the teacher answers from"
                >
                  <span className="material-symbols-outlined text-title-lg text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    attach_file
                  </span>
                </span>
              </label>
              <input
                type="text"
                placeholder="Ask about your uploaded papers or lectures…"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                disabled={asking}
                className="flex-1 px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
              />
              <button
                type="submit"
                disabled={asking || !draft.trim()}
                className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg active:scale-95 disabled:opacity-50"
              >
                {asking ? "…" : "Ask"}
              </button>
            </form>
            {attaching && (
              <p className="font-mono text-mono-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                reading {attaching}…
              </p>
            )}
          </div>
        </section>

        {/* Right Sidebar: Fox + Source Citation Inspector */}
        <aside className="flex flex-col gap-gutter-md">
          <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col items-center gap-gutter-xs">
            <TeacherSprite state={foxMood} loop size={128} className="w-28 h-28" />
            <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center">
              <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                <TypewriterText text={foxLine} speedMs={22} />
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary">
              Source Citation Inspector
            </span>
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface truncate">
              {inspected ? inspected.title : sources[0]?.originalName ?? "No citation selected"}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {inspected
                ? `“${inspected.snippet}”`
                : sources.length > 0
                  ? "Ask a question and click any citation pill to inspect the exact source passage here."
                  : "Upload a document in New Classroom to ground Tutor Chat in your materials."}
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
