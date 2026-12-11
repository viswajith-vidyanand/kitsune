/** NewClassroom â€” ported from the owner's new_classroom mockup (max-w-5xl,
 *  fox w-28, source tabs, requirement card) with live upload/ingest + plan. */
import { useEffect, useState } from "react";
import { engine } from "../api/engine";
import { useAsync, useTeacherEvents } from "../hooks";
import type { DocumentRecord } from "@kitsune/core";
import { TeacherSprite, eventToState } from "../components/TeacherSprite";

const TABS = [
  { id: "files", label: "Files", icon: "upload_file" },
  { id: "link", label: "YouTube / link", icon: "link" },
  { id: "topic", label: "Just a topic", icon: "lightbulb" }
] as const;

export function NewClassroom({ onPlanned }: { onPlanned: (plan: Awaited<ReturnType<typeof engine.plan>>) => void }) {
  const [name, setName] = useState("");
  const [level, setLevel] = useState<"Beginner" | "Intermediate" | "Advanced">("Intermediate");
  const [requirement, setRequirement] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("files");
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formats = useAsync(() => engine.formats(), []);
  const teacher = useTeacherEvents();
  const teacherState = eventToState(teacher);

  const refresh = () => engine.documents().then(setDocs).catch(() => {});
  useEffect(() => void refresh(), []);

  const upload = async (files: FileList) => {
    for (const f of Array.from(files)) {
      setBusy(f.name);
      try {
        const buf = await f.arrayBuffer();
        const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
        const doc = await engine.uploadDocument(f.name, f.type || "application/octet-stream", b64);
        if (doc.error) setError(`${f.name}: ${doc.error}`);
        await refresh();
      } finally {
        setBusy(null);
      }
    }
  };

  const plan = async () => {
    setBusy("The teacher is planningâ€¦");
    setError(null);
    try {
      onPlanned(await engine.plan(requirement.trim(), docs.map((d) => d.id)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(null);
    }
  };

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg">
      <div className="flex items-center gap-gutter-md mt-gutter-xs">
        <TeacherSprite state={teacherState} size={112} className="w-28 h-28 shrink-0" />
        <div>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">New classroom</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {teacher?.text ?? "Give me the material â€” or just the topic. I'll take it from there."}
          </p>
        </div>
      </div>

      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="flex flex-wrap gap-gutter-sm" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded transition-colors duration-state-change ${
                tab === t.id
                  ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              }`}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {t.icon}
              </span>
              <span className="font-label text-label-lg">{t.label}</span>
            </button>
          ))}
        </div>

        {tab === "files" && (
          <label
            className="flex h-36 cursor-pointer flex-col items-center justify-center gap-gutter-xs rounded border border-dashed p-4 text-center"
            style={{ borderColor: "var(--color-light-outline-variant)" }}
          >
            <input type="file" multiple className="hidden" onChange={(e) => e.target.files && upload(e.target.files)} />
            <span className="material-symbols-outlined text-headline-lg" style={{ color: "var(--color-fox)" }} aria-hidden="true">
              cloud_upload
            </span>
            <span className="font-headline text-title-lg">Drop files here, or click to choose</span>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {formats.data?.map((f) => `${f.label} (${f.extensions.join(" ")})`).join(" Â· ")}
            </span>
          </label>
        )}

        {tab === "link" && (
          <form
            className="flex gap-gutter-sm"
            onSubmit={(e) => {
              e.preventDefault();
              const input = e.currentTarget.elements.namedItem("url") as HTMLInputElement;
              const url = input.value.trim();
              if (!url) return;
              setBusy(url);
              engine
                .ingestLink(url)
                .then(async (doc) => {
                  if (doc.error) setError(doc.error);
                  await refresh();
                })
                .finally(() => {
                  setBusy(null);
                  input.value = "";
                });
            }}
          >
            <input
              name="url"
              placeholder="https://youtube.com/watch?v=â€¦ or any article URL"
              className="flex-1 rounded p-gutter-sm"
              style={{ background: "var(--color-light-surface-container)", border: "none", color: "inherit" }}
            />
            <button className="chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }}>
              Add material
            </button>
          </form>
        )}

        {tab === "topic" && (
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            No materials â€” I'll teach from my own knowledge. Web research lands soon.
          </p>
        )}
      </section>

      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <h2 className="font-title text-title-lg">Materials ({docs.length})</h2>
        {docs.map((d) => (
          <div key={d.id} className="flex items-center justify-between rounded bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-lg">{d.originalName}</span>
              <div className="flex gap-gutter-sm">
                <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {d.pages ?? "?"} pages Â· {d.textChars ?? 0} chars
                </span>
                {d.needsOcr && (
                  <span className="font-mono text-mono-sm" style={{ color: "var(--color-honey)" }}>
                    scanned â€” needs OCR
                  </span>
                )}
                {d.error && (
                  <span className="font-mono text-mono-sm" style={{ color: "var(--color-dark-error)" }}>
                    {d.error}
                  </span>
                )}
              </div>
            </div>
            <button className="chip" onClick={() => engine.deleteDocument(d.id).then(refresh)}>
              Remove
            </button>
          </div>
        ))}
        {docs.length === 0 && (
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Nothing added yet.
          </p>
        )}
      </section>

      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-sm">
      <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label className="font-label text-label-lg" htmlFor="classroomName">Classroom Name</label>
            <input id="classroomName" className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. ECT281 Electronic Circuits" />
          </div>
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg">Target Level</span>
            <div className="grid grid-cols-3 gap-gutter-xs p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              {(["Beginner", "Intermediate", "Advanced"] as const).map((l) => (
                <button key={l} onClick={() => setLevel(l)} className="px-gutter-sm py-gutter-xs rounded font-label text-label-sm transition-all duration-state-change active:scale-95" style={{ background: level === l ? "var(--color-fox)" : "transparent", color: level === l ? "#fff" : "var(--color-light-on-surface-variant)", border: "none", cursor: "pointer" }}>{l}</button>
              ))}
            </div>
          </div>
        </div>
      </section>
        <h2 className="font-title text-title-lg">What should this classroom teach?</h2>
        <textarea
          className="w-full rounded p-gutter-md font-body text-body-md"
          rows={3}
          value={requirement}
          onChange={(e) => setRequirement(e.target.value)}
          placeholder="e.g. Teach me ECT281 Electronic Circuits for the KTU minor exam, all 4 modules, exam-focused"
          style={{ background: "var(--color-light-surface-container)", border: "none", color: "inherit" }}
        />
        {error && (
          <p className="font-mono text-mono-sm" style={{ color: "var(--color-dark-error)" }}>
            {error}
          </p>
        )}
        <button
          className="mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change ease-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95 disabled:opacity-60"
          disabled={!!busy || !requirement.trim()}
          onClick={plan}
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            auto_awesome
          </span>
          <span className="font-label text-label-lg">{busy ?? "Start Class"}</span>
        </button>
        <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Planning runs on this machine â€” a few minutes for a full course.
        </p>
      </section>
    </main>
  );
}