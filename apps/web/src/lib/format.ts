/** UI-side formatting helpers (units always paired — design system voice rules). */
export function formatEtaShort(seconds: number): string {
  if (seconds <= 0) return "—";
  const m = Math.round(seconds / 60);
  if (m < 1) return "<1 min";
  if (m < 60) return `~${m} min`;
  return `~${Math.floor(m / 60)} h ${m % 60} min`;
}

export function formatTok(s: number | null): string {
  return s == null ? "—" : `${s.toFixed(1)} tok/s`;
}

/** Deterministic quiz grading (BUILD.md port #10): letters, labels, or short text. */
export function gradeQuestion(
  question: { type: string; question: string; options?: unknown[]; answer: string; analysis?: string },
  response: string
): { correct: boolean; review: boolean; explanation: string } {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const opts = (question.options ?? []).map((o, i) =>
    typeof o === "string" ? { value: String.fromCharCode(65 + i), label: o } : (o as { value: string; label: string })
  );
  const byLetter = opts.find((o) => o.value.toUpperCase() === response.toUpperCase());
  const answerLetter = opts.find((o) => o.value.toUpperCase() === (question.answer ?? "").toUpperCase());
  const correct = byLetter
    ? answerLetter?.value === byLetter.value
    : answerLetter?.label != null && norm(answerLetter.label) === norm(response)
      ? true
      : norm(question.answer ?? "") === norm(response);
  return {
    correct,
    review: !correct && norm(response) !== norm(question.answer ?? ""),
    explanation: question.analysis ?? ""
  };
}