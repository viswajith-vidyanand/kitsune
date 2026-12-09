const ITEMS = [
  { id: "library", label: "Library" },
  { id: "intake", label: "Intake" },
  { id: "now", label: "Now" },
  { id: "tutor", label: "Tutor (M2)" },
  { id: "settings", label: "Settings" }
];

export function AppRail({ active, onNavigate }: { active: string; onNavigate: (v: string) => void }) {
  return (
    <nav className="rail flex flex-col items-center gap-1 py-3" aria-label="Main">
      {ITEMS.map((it) => (
        <button
          key={it.id}
          onClick={() => onNavigate(it.id)}
          title={it.label}
          className="flex h-11 w-[52px] flex-col items-center justify-center rounded-[10px] text-[9px]"
          style={{
            color: active === it.id ? "var(--text)" : "var(--text-dim)",
            background: active === it.id ? "var(--accent-soft)" : "transparent",
            border: "none",
            cursor: "pointer"
          }}
        >
          <span aria-hidden style={{ fontSize: 14 }}>
            {it.id === "settings" ? "⚙" : it.id === "intake" ? "+" : it.id === "library" ? "▤" : it.id === "now" ? "◐" : "✎"}
          </span>
          {it.label.split(" ")[0]}
        </button>
      ))}
    </nav>
  );
}