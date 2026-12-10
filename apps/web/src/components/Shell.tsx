/**
 * Kitsune shell — ported 1:1 from the owner's library_home mockup
 * (design/stitch_character_sprite_animation_frames/library_home/code.html):
 * custom 40px titlebar, 224px rail, Material Symbols icons, token classes.
 */
export function TitleBar({
  status,
  progress,
  onToggleTheme,
  isDark,
  onWindow
}: {
  status: string;
  progress?: string;
  onToggleTheme?: () => void;
  isDark?: boolean;
  onWindow?: (action: "minimize" | "maximize" | "close") => void;
}) {
  return (
    <header
      className="titlebar h-10 shrink-0 px-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-md select-none"
      data-tauri-drag-region
    >
      <div className="flex items-center gap-gutter-sm">
        <span
          className="w-7 h-7 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center shrink-0 shadow-sm"
          aria-hidden="true"
        >
          <svg className="w-5 h-5" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path
              d="M5 6L11.5 11.5C13 10.9 14.5 10.6 16 10.6C17.5 10.6 19 10.9 20.5 11.5L27 6L26 16.5C26 22.2 21.5 26.5 16 26.5C10.5 26.5 6 22.2 6 16.5L5 6Z"
              fill="currentColor"
              fillOpacity="0.22"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path d="M9.5 17.5C10.2 16.2 12.2 16.2 12.9 17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M19.1 17.5C19.8 16.2 21.8 16.2 22.5 17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <path d="M13 21.5C14.2 23 17.8 23 19 21.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <circle cx="16" cy="20" r="1.4" fill="currentColor" />
          </svg>
        </span>
        <span className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">Kitsune</span>
        {!progress && (
          <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Study Harness
          </span>
        )}
        {progress && (
          <span className="font-mono text-mono-sm px-gutter-md py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {progress}
          </span>
        )}
      </div>

      <div className="flex items-center gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant">
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-light-secondary dark:bg-dark-secondary" aria-hidden="true" />
          <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">{status}</span>
        </div>
        {onToggleTheme && (
          <button
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="w-8 h-8 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant inline-flex items-center justify-center transition-transform active:scale-95"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              {isDark ? "light_mode" : "dark_mode"}
            </span>
          </button>
        )}
        {onWindow && (
          <div className="flex items-center gap-gutter-xs pl-gutter-xs border-l border-light-outline-variant dark:border-dark-outline-variant">
            <button onClick={() => onWindow("minimize")} aria-label="Minimize window" className="w-7 h-7 rounded-sm inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change">
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">remove</span>
            </button>
            <button onClick={() => onWindow("maximize")} aria-label="Maximize window" className="w-7 h-7 rounded-sm inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change">
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">crop_square</span>
            </button>
            <button onClick={() => onWindow("close")} aria-label="Close window" className="w-7 h-7 rounded-sm inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-error-container dark:hover:bg-dark-error-container transition-colors duration-state-change">
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">close</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

const RAIL_ITEMS = [
  { id: "library", label: "Library", icon: "local_library" },
  { id: "intake", label: "New", icon: "add_box" },
  { id: "now", label: "Now", icon: "bolt" },
  { id: "tutor", label: "Tutor", icon: "forum" },
  { id: "settings", label: "Settings", icon: "settings" }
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
    <aside className="rail w-56 shrink-0 bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-lg">
      <nav aria-label="Main navigation" className="flex flex-col gap-gutter-xs">
        {RAIL_ITEMS.map((it) => (
          <button
            key={it.id}
            onClick={() => onNavigate(it.id)}
            className={`flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded transition-colors duration-state-change ${
              active === it.id
                ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm"
                : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface"
            }`}
          >
            <span
              className="material-symbols-outlined text-title-lg"
              style={active === it.id ? { fontVariationSettings: "'FILL' 1" } : undefined}
              aria-hidden="true"
            >
              {it.icon}
            </span>
            <span className="font-label text-label-lg">{it.label}</span>
            {badge > 0 && it.id === "now" && (
              <span className="ml-auto inline-flex items-center justify-center h-5 min-w-5 px-1 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-sm">
                {badge}
              </span>
            )}
          </button>
        ))}
      </nav>
      <div className="flex flex-col gap-gutter-xs">
        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant px-gutter-md">
          local-first · no cloud
        </span>
      </div>
    </aside>
  );
}