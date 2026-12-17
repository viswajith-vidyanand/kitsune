/**
 * NewClassroom — ported 1:1 from the owner's new mockup:
 * Phase 1 header + Fox + speech bubble → Classroom Name, Target Level & Teaching
 * Style chips → 4-mode Source Picker (Drop Files, YouTube Link, Web URL, Find It
 * For Me) + Queued Sources grid cards → Cost/ETA Preview & Generate Module Plan bar.
 */
import { useEffect, useState } from "react";
import { engine, type PlanResponse } from "../api/engine";
import { useAsync } from "../hooks";
import { formatEtaShort } from "../lib/format";
import type { DocumentRecord } from "@kitsune/core";
import { TeacherSprite, TypewriterText, type FoxState } from "../components/TeacherSprite";

const SOURCE_TABS = [
  { id: "files", label: "Drop Files", icon: "upload_file", line: "“Drop your PDFs, PPTX decks, or notes!”", mood: "pointing" as FoxState },
  { id: "youtube", label: "YouTube Link", icon: "smart_display", line: "“I’ll sync chapters & Whisper captions.”", mood: "happy" as FoxState },
  { id: "web", label: "Web URL", icon: "language", line: "“Clean reader mode strips page clutter.”", mood: "idle" as FoxState },
  { id: "topic", label: "Find It For Me", icon: "travel_explore", line: "“Give me a topic and I’ll hunt sources!”", mood: "thinking" as FoxState }
] as const;

const SKILLS = [
  { id: "Socratic", icon: "psychology" },
  { id: "Visual-first", icon: "palette" },
  { id: "Code-heavy", icon: "code" },
  { id: "Exam-prep", icon: "fact_check" }
] as const;

export function NewClassroom({ onPlanned }: { onPlanned: (plan: PlanResponse) => void }) {
  const [name, setName] = useState("");
  const [level, setLevel] = useState<"Beginner" | "Intermediate" | "Mastery">("Intermediate");
  const [depth, setDepth] = useState<"quick" | "standard" | "deep">("standard");
  const [selectedSkills, setSelectedSkills] = useState<string[]>(["Socratic", "Visual-first"]);
  const [tab, setTab] = useState<(typeof SOURCE_TABS)[number]["id"]>("files");
  const [ytUrl, setYtUrl] = useState("");
  const [webUrl, setWebUrl] = useState("");
  const [topicPrompt, setTopicPrompt] = useState("");
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [foxLine, setFoxLine] = useState("“Drop your files or pick a mode!”");
  const [foxMood, setFoxMood] = useState<FoxState>("pointing");

  const formats = useAsync(() => engine.formats().catch(() => []), []);
  const probe = useAsync(() => engine.cachedProbe().catch(() => ({ cached: null, tokensPerScene: 2500 })), []);

  const refresh = () => engine.documents().then(setDocs).catch(() => {});
  useEffect(() => void refresh(), []);

  const toggleSkill = (id: string) => {
    setSelectedSkills((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
  };

  const upload = async (files: FileList) => {
    setError(null);
    for (const f of Array.from(files)) {
      setBusy(`Ingesting ${f.name}…`);
      setFoxMood("thinking");
      setFoxLine(`“Reading ${f.name}…”`);
      try {
        const buf = await f.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        const doc = await engine.uploadDocument(f.name, f.type || "application/octet-stream", btoa(bin));
        if (doc.error) setError(`${f.name}: ${doc.error}`);
        else {
          setFoxMood("happy");
          setFoxLine(doc.needsOcr ? "“Notice that scanned PDF needs OCR!”" : `“Extracted ${f.name} cleanly!”`);
        }
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(null);
      }
    }
  };

  const addLink = async (url: string, clear: () => void) => {
    const clean = url.trim();
    if (!clean) return;
    setBusy(`Fetching ${clean}…`);
    setError(null);
    setFoxMood("thinking");
    setFoxLine("“Pulling and cleaning that source…”");
    try {
      const doc = await engine.ingestLink(clean);
      if (doc.error) setError(doc.error);
      else {
        setFoxMood("happy");
        setFoxLine("“Source clipped and queued!”");
        clear();
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const effectiveRequirement = [
    topicPrompt.trim() || name.trim() || (docs[0] ? `Teach me ${docs[0].originalName}` : ""),
    `Target level: ${level}`,
    selectedSkills.length ? `Teaching style: ${selectedSkills.join(", ")}` : ""
  ]
    .filter(Boolean)
    .join(". ");

  const generatePlan = async () => {
    if (!effectiveRequirement.trim()) return;
    setBusy("Planning modules…");
    setError(null);
    setFoxMood("thinking");
    setFoxLine("“Mapping out your modules and ETAs…”");
    try {
      const planned = await engine.plan(
        effectiveRequirement,
        docs.map((d) => d.id),
        depth
      );
      onPlanned(planned);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setFoxMood("sad");
      setFoxLine("“Hit a snag planning—check the message below.”");
      setBusy(null);
    }
  };

  const totalChars = docs.reduce((n, d) => n + (d.textChars ?? 0), 0);
  const estTokens = Math.max(Math.round(totalChars / 4), 1200);
  const tokPerSec = probe.data?.cached?.tokPerSec ?? null;
  const planEtaSec = tokPerSec ? Math.round((4 * (probe.data?.tokensPerScene ?? 2500)) / tokPerSec) : null;

  return (
    <main className="flex-1 p-gutter-lg max-w-5xl mx-auto w-full flex flex-col gap-gutter-lg pb-16">
      {/* Page Header + Fox */}
      <div className="flex flex-wrap items-start justify-between gap-gutter-lg">
        <div className="flex-1 min-w-64">
          <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
            Phase 1 · Create Classroom
          </span>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface mt-gutter-xs">
            New Classroom
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Set the room’s level, teaching style, and study materials—your fox teacher will build a sequential lesson plan.
          </p>
        </div>

        <div className="w-48 flex flex-col items-center gap-gutter-xs shrink-0">
          <TeacherSprite state={foxMood} loop size={128} className="w-28 h-28" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center shadow-sm">
            <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
              <TypewriterText text={foxLine} speedMs={22} />
            </p>
          </div>
        </div>
      </div>

      {/* Step 1: Name, Level & Teaching Style */}
      <section
        aria-label="Classroom setup"
        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="classroomName" className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              Classroom Name
            </label>
            <input
              id="classroomName"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Distributed Systems & Raft"
              className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-body text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
            />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">Target Level</span>
            <div className="grid grid-cols-3 gap-gutter-xs p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
              {(["Beginner", "Intermediate", "Mastery"] as const).map((lvl) => {
                const active = level === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      setLevel(lvl);
                      setFoxMood("happy");
                      setFoxLine(`“${lvl} pace locked in!”`);
                    }}
                    className={`px-gutter-sm py-gutter-xs rounded transition-all duration-state-change active:scale-95 ${
                      active
                        ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm"
                        : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    }`}
                  >
                    <span className="font-label text-label-lg">{lvl}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
            Lesson Length &amp; Depth
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-xs p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
            {[
              { id: "quick" as const, label: "Quick · 3–4 scenes/mod" },
              { id: "standard" as const, label: "Standard · 4–6 scenes/mod" },
              { id: "deep" as const, label: "Deep · 5–7 scenes/mod" }
            ].map((d) => {
              const active = depth === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setDepth(d.id);
                    setFoxMood("pointing");
                    setFoxLine(
                      d.id === "deep"
                        ? "“Full derivations, worked examples, walkthroughs, and quizzes!”"
                        : d.id === "quick"
                          ? "“Tight sprint—core concept, lab, and exit check.”"
                          : "“Balanced classroom with slides, worked examples, video/lab, and quizzes.”"
                    );
                  }}
                  className={`px-gutter-sm py-gutter-xs rounded transition-all duration-state-change active:scale-95 ${
                    active
                      ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm"
                      : "text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  }`}
                >
                  <span className="font-label text-label-sm">{d.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
            Teaching Style &amp; Skills
          </span>
          <div className="flex flex-wrap gap-gutter-sm">
            {SKILLS.map((s) => {
              const pressed = selectedSkills.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => toggleSkill(s.id)}
                  className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full transition-transform duration-state-change active:scale-95 ${
                    pressed
                      ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                      : "bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant"
                  }`}
                >
                  <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                    {s.icon}
                  </span>
                  <span className="font-label text-label-lg">{s.id}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Step 2: 4-Mode Source Picker */}
      <section
        aria-label="Study materials"
        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Add Study Materials</h2>
          {/* Independent toggle buttons, not a tablist: no tabpanel, no
                  aria-controls, no arrow keys. Announcing "tab, 1 of 4" promised
                  arrow navigation that does not exist. */}
          <div
            role="group"
            aria-label="Source input modes"
            className="inline-flex flex-wrap p-gutter-xs rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant gap-gutter-xs"
          >
            {SOURCE_TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setTab(t.id);
                    setFoxMood(t.mood);
                    setFoxLine(t.line);
                  }}
                  className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded transition-all duration-state-change ${
                    active
                      ? "bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm"
                      : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  }`}
                >
                  <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
                    {t.icon}
                  </span>
                  <span className="font-label text-label-lg">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Drop Files */}
        {tab === "files" && (
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.length) void upload(e.dataTransfer.files);
            }}
            className="panel-enter cursor-pointer rounded-md border-2 border-dashed border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-lg flex flex-col items-center text-center gap-gutter-sm"
          >
            {/* sr-only, not hidden: `hidden` (display:none) drops the input out of
                the a11y tree and tab order, so the file picker was keyboard-
                unreachable — only the surrounding <label> opened it. */}
            <input
              type="file"
              multiple
              className="sr-only"
              onChange={(e) => {
                if (e.target.files) void upload(e.target.files);
                e.target.value = ""; // allow re-picking the same file
              }}
            />
            <span className="material-symbols-outlined text-headline-lg text-light-primary dark:text-dark-primary" aria-hidden="true">
              cloud_upload
            </span>
            <p className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Drop PDFs, lecture slides, or Markdown notes here
            </p>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {formats.data?.length
                ? formats.data.map((f) => `${f.label} (${f.extensions.join(" ")})`).join(" · ")
                : "Supports local OCR checks for scanned PDFs and Whisper audio extraction."}
            </p>
          </label>
        )}

        {/* YouTube Link */}
        {tab === "youtube" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void addLink(ytUrl, () => setYtUrl(""));
            }}
            className="panel-enter rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
          >
            <label htmlFor="ytInput" className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              YouTube Video or Playlist URL
            </label>
            <div className="flex flex-wrap gap-gutter-sm">
              <input
                id="ytInput"
                type="url"
                value={ytUrl}
                onChange={(e) => setYtUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=…"
                className="flex-1 min-w-56 px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
              />
              <button
                type="submit"
                disabled={!!busy || !ytUrl.trim()}
                className="px-gutter-md py-gutter-sm rounded bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-lg transition-transform duration-state-change active:scale-95 disabled:opacity-50"
              >
                Fetch Transcript
              </button>
            </div>
          </form>
        )}

        {/* Web URL */}
        {tab === "web" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void addLink(webUrl, () => setWebUrl(""));
            }}
            className="panel-enter rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
          >
            <label htmlFor="webInput" className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              Article or Documentation URL
            </label>
            <div className="flex flex-wrap gap-gutter-sm">
              <input
                id="webInput"
                type="url"
                value={webUrl}
                onChange={(e) => setWebUrl(e.target.value)}
                placeholder="https://raft.github.io/"
                className="flex-1 min-w-56 px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface"
              />
              <button
                type="submit"
                disabled={!!busy || !webUrl.trim()}
                className="px-gutter-md py-gutter-sm rounded bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-lg transition-transform duration-state-change active:scale-95 disabled:opacity-50"
              >
                Clip Page
              </button>
            </div>
          </form>
        )}

        {/* Topic / Find It For Me */}
        {tab === "topic" && (
          <div className="panel-enter rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
            <label htmlFor="topicInput" className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              What should I teach &amp; curate for you?
            </label>
            <input
              id="topicInput"
              type="text"
              value={topicPrompt}
              onChange={(e) => setTopicPrompt(e.target.value)}
              placeholder="e.g. Explain Raft leader election, log replication, and split votes"
              className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
            />
          </div>
        )}

        {/* Learning Goal / Focus field (always available) */}
        {tab !== "topic" && (
          <div className="flex flex-col gap-gutter-xs">
            <label htmlFor="goalInput" className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Focus / Exam Goal (optional if Classroom Name is set)
            </label>
            <input
              id="goalInput"
              type="text"
              value={topicPrompt}
              onChange={(e) => setTopicPrompt(e.target.value)}
              placeholder="e.g. Focus on derivations, worked examples, and likely exam questions"
              className="w-full px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface dark:text-dark-on-surface"
            />
          </div>
        )}

        {/* Queued Sources Grid */}
        <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Queued Sources ({docs.length})
          </span>

          {docs.length === 0 ? (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No files added yet—drop files above or switch to “Find It For Me”.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-sm">
              {docs.map((d) => {
                const isVideo = d.mime.includes("video") || d.mime.includes("youtube");
                return (
                  <div
                    key={d.id}
                    className={`p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border flex flex-col gap-gutter-xs ${
                      d.needsOcr
                        ? "border-light-tertiary dark:border-dark-tertiary"
                        : d.error
                          ? "border-light-error dark:border-dark-error"
                          : "border-light-outline-variant dark:border-dark-outline-variant"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-gutter-xs">
                      <span
                        className={`material-symbols-outlined text-title-lg ${
                          d.needsOcr
                            ? "text-light-tertiary dark:text-dark-tertiary"
                            : "text-light-secondary dark:text-dark-secondary"
                        }`}
                        aria-hidden="true"
                      >
                        {d.needsOcr ? "document_scanner" : isVideo ? "smart_display" : "description"}
                      </span>
                      <span
                        className={`font-label text-label-sm px-gutter-sm py-0.5 rounded-full ${
                          d.needsOcr
                            ? "bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container"
                            : d.error
                              ? "bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container"
                              : "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                        }`}
                      >
                        {d.needsOcr ? "Scanned · Needs OCR" : d.error ? "Failed" : isVideo ? "Whisper Ready" : "Extracted"}
                      </span>
                    </div>
                    <p className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                      {d.originalName}
                    </p>
                    <div className="flex items-center justify-between gap-gutter-xs pt-gutter-xs">
                      <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                        {d.pages != null ? `${d.pages} pages · ` : ""}
                        {d.textChars != null ? `${(d.textChars / 1000).toFixed(1)}k chars` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => void engine.deleteDocument(d.id).then(refresh)}
                        className="px-gutter-sm py-0.5 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm hover:text-light-error dark:hover:text-dark-error"
                      >
                        Remove
                      </button>
                    </div>
                    {d.error && <p className="font-mono text-mono-sm text-light-error dark:text-dark-error">{d.error}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {error && <p className="font-mono text-mono-sm text-light-error dark:text-dark-error">{error}</p>}

      {/* Cost / ETA Preview & Commit Bar */}
      <section
        aria-label="Plan generation summary"
        className="rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
      >
        <div className="flex flex-wrap items-center gap-gutter-lg">
          <div>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Estimated Input
            </span>
            <p className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {docs.length > 0 ? `~${estTokens.toLocaleString()} tokens · Local` : "Topic-driven · Local"}
            </p>
          </div>
          <div>
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Plan Generation ETA
            </span>
            <p className="font-mono text-mono-md text-light-secondary dark:text-dark-secondary tabular-nums">
              {planEtaSec && tokPerSec ? `${formatEtaShort(planEtaSec)} @ ${tokPerSec.toFixed(1)} tok/s` : "Measuring on start"}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={!!busy || !effectiveRequirement.trim()}
          onClick={() => void generatePlan()}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm transition-transform duration-state-change hover:bg-light-primary-container dark:hover:bg-dark-primary-container active:scale-95 disabled:opacity-55"
        >
          <span className="font-label text-label-lg">{busy ?? "Generate Module Plan"}</span>
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      </section>
    </main>
  );
}
