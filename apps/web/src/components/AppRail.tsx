const ITEMS = [
  { id: "library", label: "Library" },
  { id: "intake", label: "New" },
  { id: "now", label: "Now" },
  { id: "settings", label: "Settings" }
] as const;

export function AppRail({
  active,
  onNavigate,
  badge = 0
}: {
  active: string;
  onNavigate: (v: string) => void;
  badge?: number;
}) {
  return (
    <nav className="rail flex flex-col items-center gap-1 py-3" aria-label="Main">
      {ITEMS.map((it) => (
        <button
          key={it.id}
          onClick={() => onNavigate(it.id)}
          title={it.label}
          className="relative flex h-14 w-[56px] flex-col items-center justify-center rounded-[10px] text-[9px] font-label"
          style={{
            color: active === it.id ? "var(--color-dark-on-surface)" : "var(--color-dark-on-surface-variant)",
            background: active === it.id ? "var(--color-dark-surface-container-high)" : "transparent",
            border: "none",
            cursor: "pointer"
          }}
        >
          <span aria-hidden style={{ fontSize: 14 }}>
            {it.id === "settings" ? "⚙" : it.id === "intake" ? "+" : it.id === "library" ? "▤" : "◐"}
          </span>
          {it.label}
          {badge > 0 && it.id === "now" && (
            <span
              className="absolute right-1 top-1 h-2 w-2 rounded-full"
              style={{ background: "var(--color-fox)" }}
            />
          )}
        </button>
      ))}
    </nav>
  );
}