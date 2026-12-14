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

function extractAnswers(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.flatMap(extractAnswers);
  if (typeof raw === "string") return raw.trim() ? [raw.trim()] : [];
  if (typeof raw === "number") return [String(raw)];
  if (raw && typeof raw === "object") {
    const o = raw as { value?: unknown; label?: unknown };
    return [...extractAnswers(o.value), ...extractAnswers(o.label)];
  }
  return [];
}

/** Deterministic quiz grading (BUILD.md port #10): letters, arrays, labels, or short text. */
export function gradeQuestion(
  question: { type: string; question: string; options?: unknown[]; answer?: unknown; analysis?: string },
  response: string
): { correct: boolean; review: boolean; explanation: string } {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const opts = (question.options ?? []).map((o, i) =>
    typeof o === "string"
      ? { value: String.fromCharCode(65 + i), label: o }
      : {
          value: String((o as { value?: unknown }).value ?? String.fromCharCode(65 + i)),
          label: String((o as { label?: unknown; value?: unknown }).label ?? (o as { value?: unknown }).value ?? "")
        }
  );
  const expected = extractAnswers(question.answer);
  const expectedValues = expected.map((exp) => {
    const matched = opts.find(
      (o) => o.value.toUpperCase() === exp.toUpperCase() || norm(o.label) === norm(exp)
    );
    return (matched?.value ?? exp).toUpperCase();
  });

  const respUpper = response.trim().toUpperCase();
  const byLetter = opts.find((o) => o.value.toUpperCase() === respUpper);
  const correct =
    expected.length > 0 &&
    (byLetter
      ? expectedValues.includes(byLetter.value.toUpperCase())
      : expected.some((exp) => norm(exp) === norm(response)));

  return {
    correct,
    review: !correct && expected.every((exp) => norm(response) !== norm(exp)),
    explanation: question.analysis ?? ""
  };
}