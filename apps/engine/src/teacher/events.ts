/**
 * Teacher event stream (ui-spec Â§13, BUILD.md Â§3/Â§4).
 *
 * The engine emits normalized behavior intents; the UI's TeacherSprite consumes
 * them and renders personality. Transport is GET /api/teacher/events (SSE) â€”
 * Step 8 wires it to your component; the emitter is deliberately transport-free.
 */
import type { TeacherEvent } from "@kitsune/core";

export class TeacherEventBus {
  private listeners = new Set<(e: TeacherEvent) => void>();
  private history: TeacherEvent[] = [];

  subscribe(fn: (e: TeacherEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(event: TeacherEvent): void {
    this.history.push(event);
    if (this.history.length > 50) this.history.shift();
    for (const fn of this.listeners) fn(event);
  }

  recent(n = 10): TeacherEvent[] {
    return this.history.slice(-n);
  }

  /** Convenience emitters used by the pipeline steps ahead. */
  speech = (text: string) => this.emit({ type: "speech", text });
  point = (target: string) => this.emit({ type: "point", target });
  greet = (returning = false) => this.emit({ type: returning ? "greet_returning" : "greet" });
  verdict = (correct: boolean, confidence?: number) =>
    this.emit({ type: correct ? "celebrate" : "encourage", confidence });
  reviewLastWeek = () => this.emit({ type: "review_last_week" });
  summarize = () => this.emit({ type: "summarize" });
  previewNext = () => this.emit({ type: "preview_next" });
}