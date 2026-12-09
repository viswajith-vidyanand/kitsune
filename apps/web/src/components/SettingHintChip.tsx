import { useState } from "react";
import { HINTS } from "../content/hints";

/**
 * Â§18 hover-hint demo: tooltip (what/why) + teacher speech bubble.
 * Keyboard focus fires the same hints â€” never mouse-only.
 */
export function SettingHintChip({ id }: { id: string }) {
  const hint = HINTS.find((h) => h.id === id);
  const [open, setOpen] = useState(false);
  if (!hint) return null;
  return (
    <span className="relative inline-block">
      <button
        className="chip"
        style={{ background: "var(--color-dark-surface-container-high)", cursor: "help" }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        {hint.label}
      </button>
      {open && (
        <span
          className="card absolute left-0 top-[130%] z-10 block p-3 shadow-[0 8px 24px rgba(0,0,0,.4)]"
          style={{ width: 260 }}
        >
          <strong style={{ fontSize: 12 }}>{hint.hint.what}</strong>
          <p style={{ color: "var(--color-dark-on-surface-variant)", margin: "2px 0 6px" }}>{hint.hint.why}</p>
          <span
            className="block rounded-[10px] p-2 text-[12px]"
            style={{ background: "var(--color-dark-primary-container)", border: "1px solid var(--color-dark-outline-variant)" }}
          >
            {hint.hint.teacher}
          </span>
        </span>
      )}
    </span>
  );
}
