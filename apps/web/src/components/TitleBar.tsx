export function TitleBar({ status }: { status: string }) {
  return (
    <div
      className="titlebar flex items-center justify-between px-3"
      style={{ background: "var(--color-dark-background)", borderBottom: "1px solid var(--color-dark-outline-variant)" }}
    >
      <div className="flex items-center gap-2" data-tauri-drag-region style={{ width: 220 }}>
        <span
          aria-hidden
          style={{
            width: 14,
            height: 14,
            borderRadius: 4,
            background: "var(--color-dark-primary)",
            display: "inline-block"
          }}
        />
        <span className="text-[12px] font-semibold tracking-wide">LearnSmith</span>
      </div>
      <span className="chip gauge">{status}</span>
      <div className="flex items-center gap-2" style={{ width: 120, justifyContent: "flex-end" }}>
        <span className="gauge" style={{ color: "var(--color-dark-on-surface-variant)", fontSize: 11 }}>
          qwen3:8b Â· idle
        </span>
      </div>
    </div>
  );
}
