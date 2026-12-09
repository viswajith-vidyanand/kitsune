import { useState } from "react";
import { HINTS } from "../content/hints";

/**
 * §18 hover-hint demo: tooltip (what/why) + teacher speech bubble.
 * Keyboard focus fires the same hints — never mouse-only.
 */
export function SettingHintChip({ id }: { id: string }) {
  const hint = HINTS.find((h) => h.id === id);
  const [open, setOpen] = useState(false);
  if (!hint) return null;
  return (
    <span className="relative inline-block">
      <button
        className="chip"
        style={{ background: "var(--surface-2)", cursor: "help" }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {hint.label}
      </button>
      {open && (
        <span
          className="card absolute left-0 top-[130%] z-10 block p-3 shadow-[var(--shadow-1)]"
          style={{ width: 260 }}
        >
          <strong style={{ fontSize: 12 }}>{hint.hint.what}</strong>
          <p style={{ color: "var(--text-dim)", margin: "2px 0 6px" }}>{hint.hint.why}</p>
          <span
            className="block rounded-[10px] p-2 text-[12px]"
            style={{ background: "var(--accent-soft)", border: "1px solid var(--border)" }}
          >
            {hint.hint.teacher}
          </span>
        </span>
      )}
    </span>
  );
}