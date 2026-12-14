/**
 * VideoScene — ported 1:1 from the owner's video mockup:
 * 16:9 dark stage with interactive Play/Pause, caption overlay, progress bar,
 * clickable Synced Transcript lines, and Check for Understanding unlock bar.
 */
import { useState } from "react";
import type { FoxState } from "./TeacherSprite";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function VideoScene({
  title,
  clipTitle,
  startSec,
  durationSec,
  transcript,
  teacherComment,
  watched,
  onWatchDone,
  onMood
}: {
  title: string;
  clipTitle: string;
  startSec: number;
  durationSec: number;
  transcript: string;
  teacherComment: string;
  watched: boolean;
  onWatchDone: () => void;
  onMood?: (mood: FoxState, line?: string) => void;
}) {
  const sentences = (transcript ? transcript.split(/(?<=[.!?])\s+/) : [teacherComment]).filter(Boolean).slice(0, 24);
  const [playing, setPlaying] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const segDuration = Math.max(durationSec, 20);
  const currentSec = startSec + Math.round((activeIdx / Math.max(sentences.length, 1)) * segDuration);
  const endSec = startSec + segDuration;
  const pct = sentences.length > 1 ? Math.round(((activeIdx + 1) / sentences.length) * 100) : 50;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-gutter-lg paper-slide-enter">
      {/* Left: Video Stage + Check for Understanding */}
      <div className="flex flex-col gap-gutter-md">
        <section
          aria-label="Video segment"
          className="rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden shadow-sm"
        >
          <div className="p-gutter-xl bg-light-inverse-surface dark:bg-dark-surface-container-lowest text-light-inverse-on-surface dark:text-dark-on-surface flex flex-col items-center justify-center gap-gutter-md min-h-56">
            <span
              className="material-symbols-outlined text-display-lg text-light-inverse-primary dark:text-dark-primary"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              {playing ? "pause_circle" : "play_circle"}
            </span>
            <p className="font-title text-title-lg text-center">{clipTitle || title}</p>
            <p className="font-body text-body-lg text-center max-w-lg opacity-90">
              “{sentences[activeIdx] ?? teacherComment}”
            </p>
          </div>

          <div className="p-gutter-md flex items-center gap-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              aria-label={playing ? "Pause video" : "Play video"}
              onClick={() => {
                const next = !playing;
                setPlaying(next);
                onMood?.(next ? "happy" : "idle", next ? "“Watch closely for the key step!”" : "“Paused—click any transcript line.”");
              }}
              className="w-9 h-9 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center active:scale-95"
            >
              <span
                className="material-symbols-outlined text-title-lg"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                {playing ? "pause" : "play_arrow"}
              </span>
            </button>
            <div className="flex-1 h-2 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-state-change"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {mmss(currentSec)} / {mmss(endSec)}
            </span>
          </div>
        </section>

        {/* Check for Understanding */}
        <section
          aria-label="Check for understanding"
          className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
        >
          <div>
            <span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary">
              Check for Understanding
            </span>
            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
              {teacherComment || "Finish watching this segment to unlock the next step."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onMood?.("celebrating", "“Segment complete! Next step unlocked.”");
              onWatchDone();
            }}
            className="inline-flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary shadow-sm active:scale-95"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              {watched ? "check_circle" : "lock_open"}
            </span>
            <span className="font-label text-label-lg">
              {watched ? "Continue to Next Step" : "Complete & Unlock Next"}
            </span>
          </button>
        </section>
      </div>

      {/* Right: Synced Transcript */}
      <aside
        aria-label="Synced transcript"
        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-xs max-h-[420px] overflow-auto"
      >
        <div className="flex items-center justify-between pb-gutter-xs">
          <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Synced Transcript</h2>
          <span className="material-symbols-outlined text-label-lg text-light-secondary dark:text-dark-secondary" aria-hidden="true">
            graphic_eq
          </span>
        </div>
        {sentences.map((line, i) => {
          const ts = mmss(startSec + Math.round((i / Math.max(sentences.length, 1)) * segDuration));
          const active = i === activeIdx;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setActiveIdx(i)}
              className={`text-left p-gutter-xs rounded transition-colors ${
                active
                  ? "bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              }`}
            >
              <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary mr-gutter-xs">{ts}</span>
              <span className="font-body text-body-md">{line}</span>
            </button>
          );
        })}
      </aside>
    </div>
  );
}
