/** NewClassroom — sources + requirement, then the planner (BUILD.md port #7). */
import { useState } from "react";
import { engine } from "../api/engine";
import type { DocumentRecord } from "@learnsmith/core";
import { useAsync } from "../hooks";

export function NewClassroom({ onPlanned }: { onPlanned: (plan: Awaited<ReturnType<typeof engine.plan>>) => void }) {
  const [requirement, setRequirement] = useState("");
  const [tab, setTab] = useState<"files" | "link" | "topic">("files");
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formats = useAsync(() => engine.formats(), []);

  const refresh = () => engine.documents().then(setDocs).catch(() => {});
  useState(() => void refresh());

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

  const addLink = async (url: string) => {
    if (!url.trim()) return;
    setBusy(url);
    try {
      const doc = await engine.ingestLink(url);
      if (doc.error) setError(doc.error);
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const plan = async () => {
    setBusy("planning");
    setError(null);
    try {
      const p = await engine.plan(requirement.trim(), docs.map((d) => d.id));
      onPlanned(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-[980px] p-gutter-lg">
      <h1 className="mb-1 font-display text-[22px] font-semibold">New classroom</h1>
      <p className="mb-6 text-[13px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>
        Give the teacher materials, or a topic — or both.
      </p>

      <div className="mb-4 flex gap-2">
        {(["files", "link", "topic"] as const).map((t) => (
          <button
            key={t}
            className="chip"
            style={{
              background: tab === t ? "var(--color-fox)" : "transparent",
              color: tab === t ? "#fff" : "var(--color-dark-on-surface-variant)",
              border: "none",
              cursor: "pointer"
            }}
            onClick={() => setTab(t)}
          >
            {t === "files" ? "Files" : t === "link" ? "YouTube / web link" : "Just a topic"}
          </button>
        ))}
      </div>

      {tab === "files" && (
        <label
          className="card flex h-32 cursor-pointer flex-col items-center justify-center p-4"
          style={{ borderStyle: "dashed" }}
        >
          <input type="file" multiple className="hidden" onChange={(e) => e.target.files && upload(e.target.files)} />
          <span className="font-display">Drop files here, or click to choose</span>
          <span className="mt-1 text-[11px] gauge" style={{ color: "var(--color-dark-on-surface-variant)" }}>
            {formats.data?.map((f) => `${f.label} (${f.extensions.join(" ")})`).join(" · ")}
          </span>
        </label>
      )}

      {tab === "link" && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const input = (e.currentTarget.elements.namedItem("url") as HTMLInputElement);
            void addLink(input.value).then(() => (input.value = ""));
          }}
        >
          <input name="url" placeholder="https://youtube.com/watch?v=… or any page" className="flex-1 rounded-[8px] p-2" style={{ background: "var(--color-dark-surface-container-high)", border: "none", color: "inherit" }} />
          <button className="chip" style={{ background: "var(--color-fox)", color: "#fff", border: "none" }}>
            Add
          </button>
        </form>
      )}

      {tab === "topic" && (
        <p className="text-[13px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>
          No materials — the teacher will teach from its own knowledge. (Web research lands in Step 10.)
        </p>
      )}

      <section className="mt-6">
        <h2 className="mb-2 font-display text-[15px]">Materials ({docs.length})</h2>
        {docs.map((d) => (
          <div key={d.id} className="card mb-2 flex items-center justify-between p-3">
            <div>
              <p className="text-[13px]">{d.originalName}</p>
              <div className="mt-1 flex gap-2">
                <span className="chip gauge">{d.pages ?? "?"} pages</span>
                {d.needsOcr && (
                  <span className="chip" style={{ color: "var(--color-honey)" }}>
                    scanned — needs OCR
                  </span>
                )}
                {d.error && (
                  <span className="chip" style={{ color: "var(--color-dark-error)" }}>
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
      </section>

      <section className="mt-6">
        <label className="mb-2 block font-display text-[15px]">What should this classroom teach?</label>
        <textarea
          className="w-full rounded-[8px] p-3 text-[13px]"
          rows={3}
          value={requirement}
          onChange={(e) => setRequirement(e.target.value)}
          placeholder="e.g. Teach me ECT281 Electronic Circuits for the KTU minor exam, all 4 modules, exam-focused"
          style={{ background: "var(--color-dark-surface-container-high)", border: "none", color: "inherit" }}
        />
      </section>

      {error && <p className="mt-3 text-[12px]" style={{ color: "var(--color-dark-error)" }}>{error}</p>}

      <button
        className="mt-4 w-full rounded-[8px] p-3 font-display text-[15px]"
        style={{ background: "var(--color-fox)", color: "#fff", border: "none", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
        disabled={!!busy || !requirement.trim()}
        onClick={plan}
      >
        {busy ? busy : "Start Class →"}
      </button>
      <p className="mt-2 text-center text-[11px] gauge" style={{ color: "var(--color-dark-on-surface-variant)" }}>
        The teacher plans the modules on this machine — this takes a few minutes.
      </p>
    </div>
  );
}