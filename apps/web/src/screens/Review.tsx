/**
 * Review — spaced recall (learnharness flashcards-vision, ported):
 * one cue at a time, reveal the answer, self-rate Again/Hard/Good/Easy.
 * No model call per answer; the schedule is deterministic in the engine.
 */
import { useCallback, useState } from "react";
import { engine } from "../api/engine";
import { useAsync } from "../hooks";
import { TeacherSprite, TypewriterText, type FoxState } from "../components/TeacherSprite";
import { formatEtaShort } from "../lib/format";

const GRADES = [
  { g: "again" as const, label: "Again", hint: "didn't come to mind — relearn" },
  { g: "hard" as const, label: "Hard", hint: "came back, but slowly" },
  { g: "good" as const, label: "Good", hint: "recalled it" },
  { g: "easy" as const, label: "Easy", hint: "instant" }
];

const foxLines: Record<string, string> = {
  again: "“That one didn't land — we'll see it again in a minute.”",
  hard: "“It came back, just slowly. That's worth another pass.”",
  good: "“Got it. I'll give it some room before we meet again.”",
  easy: "“Instant. Nice — that one's staying.”"
};

export function Review({ lessonId, onExit }: { lessonId?: string | null; onExit: () => void }) {
  const [revealed, setRevealed] = useState(false);
  const [foxMood, setFoxMood] = useState<FoxState>("pointing");
  const [foxLine, setFoxLine] = useState("“Pick a cue and try to recall it before you look.”");
  const [sessionDone, setSessionDone] = useState(0);
  const [seeding, setSeeding] = useState(false);

  const due = useAsync(() => engine.dueCards().catch(() => ({ cards: [], count: 0 })), [sessionDone]);
  const library = useAsync(() => engine.flashcards().catch(() => ({ cards: [], total: 0, due: 0 })), [sessionDone]);

  const card = due.data?.cards[0];
  const dueCount = due.data?.count ?? 0;

  const seed = useCallback(async () => {
    if (!lessonId || seeding) return;
    setSeeding(true);
    try {
      const r = await engine.seedCards(lessonId);
      setFoxMood("celebrating");
      setFoxLine(`“Made ${r.added} card${r.added === 1 ? "" : "s"} from this classroom's questions.”`);
      setSessionDone((n) => n + 1);
    } catch (e) {
      setFoxLine(`“Couldn't make cards: ${e instanceof Error ? e.message : String(e)}”`);
    } finally {
      setSeeding(false);
    }
  }, [lessonId, seeding]);

  const grade = async (g: (typeof GRADES)[number]["g"]) => {
    if (!card) return;
    setFoxMood(g === "again" ? "sad" : g === "easy" ? "celebrating" : "happy");
    setFoxLine(foxLines[g] ?? foxLines.good!);
    try {
      await engine.gradeCard(card.id, g);
      setRevealed(false);
      setSessionDone((n) => n + 1);
    } catch {
      setFoxLine("“Couldn't save that — the engine is offline.”");
    }
  };

  return (
    <main className="flex-1 p-gutter-lg max-w-4xl mx-auto w-full flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div>
          <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">Spaced recall</span>
          <h1 className="font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface">Review</h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {dueCount > 0
              ? `${dueCount} cue${dueCount === 1 ? "" : "s"} due — recall first, then look.`
              : "Nothing due. Come back when a card's timer runs out."}
          </p>
        </div>
        <div className="flex flex-col items-center gap-gutter-xs shrink-0">
          <TeacherSprite state={foxMood} loop size={128} className="w-28 h-28" />
          <div className="w-full px-gutter-sm py-gutter-xs rounded-md bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-center">
            <p className="font-label text-label-sm">
              <TypewriterText text={foxLine} speedMs={22} />
            </p>
          </div>
        </div>
      </div>

      {/* the card */}
      {card ? (
        <article
          key={card.id}
          className="paper-slide-enter rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl shadow-sm flex flex-col gap-gutter-lg"
        >
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary">{card.topic}</span>
            <span className="font-mono text-mono-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {card.state === "new" ? "new" : `${card.reps} seen · every ${card.interval >= 1 ? formatEtaShort(card.interval * 86400).replace("≈ ", "") : "<1 min"}`}
              {card.lapses > 0 ? ` · ${card.lapses} lapse${card.lapses === 1 ? "" : "s"}` : ""}
            </span>
          </div>

          <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            {card.question}
          </h2>

          {revealed ? (
            <div className="panel-enter rounded-md bg-light-secondary-container dark:bg-dark-secondary-container p-gutter-md flex flex-col gap-gutter-md">
              <p className="font-body text-body-lg text-light-on-secondary-container dark:text-dark-on-secondary-container">
                {card.answer}
              </p>
              <span className="font-label text-label-sm opacity-80">Did it come to mind?</span>
              <div className="flex flex-wrap gap-gutter-sm">
                {GRADES.map((g) => (
                  <button
                    key={g.g}
                    title={g.hint}
                    onClick={() => void grade(g.g)}
                    className="px-gutter-md py-gutter-sm rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg transition-transform duration-state-change active:scale-95"
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <button
              onClick={() => setRevealed(true)}
              className="self-start px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg shadow-sm transition-transform duration-state-change active:scale-95"
            >
              Show the answer
            </button>
          )}
        </article>
      ) : (
        <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md items-start">
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {library.data && library.data.total > 0
              ? `All ${library.data.total} card${library.data.total === 1 ? "" : "s"} are resting. New cues appear as their timers run out.`
              : "No cards yet. Cards come from the quiz questions in a classroom you've built — one question, one cue."}
          </p>
          {lessonId && (
            <button
              onClick={() => void seed()}
              disabled={seeding}
              className="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-md rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg shadow-sm transition-transform duration-state-change active:scale-95 disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                style
              </span>
              {seeding ? "Making cards…" : "Make cards from this classroom"}
            </button>
          )}
        </section>
      )}

      {/* the library — grouped by topic, expandable like their "reasoning-chains view" */}
      {library.data && library.data.total > 0 && (
        <section className="flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-lg">Library · {library.data.total} cues</h2>
          <div className="flex flex-col gap-gutter-xs">
            {[...new Set(library.data.cards.map((c) => c.topic))].map((topic) => (
              <div
                key={topic}
                className="px-gutter-md py-gutter-sm rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between"
              >
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{topic}</span>
                <span className="font-mono text-mono-xs text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {library.data!.cards.filter((c) => c.topic === topic).length} cues
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <button className="self-start chip" onClick={onExit}>
        ← Back
      </button>
    </main>
  );
}