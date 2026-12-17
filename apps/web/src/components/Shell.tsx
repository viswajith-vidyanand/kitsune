/**
 * Kitsune shell — ported 1:1 from the owner's prototype:
 * custom 40px draggable titlebar with pulsing status dot, theme toggle,
 * window controls, 224px side rail with Study Streak mini card.
 *
 * The window controls drive Tauri's core:window commands, which require
 * explicit allow-* permissions in src-tauri/capabilities/default.json.
 */
import { useEffect, useState } from "react";
import { inTauri } from "../api/db";

/** The live maximized state, so the button shows restore vs. maximize. */
function useMaximized(): boolean {
  const [max, setMax] = useState(false);
  useEffect(() => {
    if (!inTauri()) return;
    let dead = false;
    let off: (() => void) | undefined;
    void (async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const win = getCurrentWindow();
        setMax(await win.isMaximized());
        off = await win.onResized(async () => {
          if (!dead) setMax(await win.isMaximized());
        });
        // resolved after cleanup — the listener would outlive the component
        if (dead) off();
      } catch {
        /* browser preview — no window to observe */
      }
    })();
    return () => {
      dead = true;
      off?.();
    };
  }, []);
  return max;
}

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
  const maximized = useMaximized();
  return (
    <header
      className="titlebar h-10 shrink-0 px-gutter-md bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-gutter-md select-none"
      data-tauri-drag-region
      onDoubleClick={(e) => {
        // a dblclick bubbling from a control button must not maximize the window
        if ((e.target as HTMLElement).closest("button")) return;
        onWindow?.("maximize");
      }}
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
        <span className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Kitsune</span>
        <span className="font-label text-label-sm px-gutter-sm py-0.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {progress ?? "Study Harness"}
        </span>
      </div>

      {/* Engine / Model Status Chip */}
      <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant">
        <span
          data-component-id="badge-dot"
          data-component-type="badge"
          data-component-variant="dot"
          role="status"
          aria-label="Engine status"
          className="inline-block w-2.5 h-2.5 rounded-full bg-light-secondary dark:bg-dark-secondary"
        />
        <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface tabular-nums">{status}</span>
      </div>

      <div className="flex items-center gap-gutter-sm">
        {onToggleTheme && (
          <button
            id="themeToggleBtn"
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle light or dark room theme"
            className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant transition-transform duration-state-change hover:bg-light-surface-container dark:hover:bg-dark-surface-container-high active:scale-95"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              {isDark ? "light_mode" : "dark_mode"}
            </span>
          </button>
        )}
        {onWindow && (
          <div className="flex items-center gap-gutter-xs pl-gutter-xs border-l border-light-outline-variant dark:border-dark-outline-variant">
            <button
              type="button"
              onClick={() => onWindow("minimize")}
              aria-label="Minimize window"
              className="w-7 h-7 rounded-sm inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">remove</span>
            </button>
            <button
              type="button"
              onClick={() => onWindow("maximize")}
              aria-label={maximized ? "Restore window" : "Maximize window"}
              className="w-7 h-7 rounded-sm inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-label-lg" aria-hidden="true">{maximized ? "filter_none" : "crop_square"}</span>
            </button>
            <button
              type="button"
              onClick={() => onWindow("close")}
              aria-label="Close window"
              className="w-7 h-7 rounded-sm inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-error-container dark:hover:bg-dark-error-container hover:text-light-error dark:hover:text-dark-error transition-colors duration-state-change"
            >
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
  { id: "review", label: "Review", icon: "style" },
  { id: "knowledge", label: "Knowledge", icon: "hub" },
  { id: "tutor", label: "Tutor", icon: "forum" },
  { id: "settings", label: "Settings", icon: "tune" }
] as const;

export function AppRail({
  active,
  onNavigate,
  badge = 0,
  dueBadge = 0,
  streakDays = 0,
  scenesCleared = 0
}: {
  active: string;
  onNavigate: (v: string) => void;
  badge?: number;
  /** cues due for spaced review — the Review item's badge */
  dueBadge?: number;
  streakDays?: number;
  scenesCleared?: number;
}) {
  return (
    <aside className="rail w-56 shrink-0 bg-light-surface-container-low dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-lg">
      <nav aria-label="Main navigation" className="flex flex-col gap-gutter-xs">
        {RAIL_ITEMS.map((it) => {
          const isActive = active === it.id;
          return (
            <button
              key={it.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => onNavigate(it.id)}
              className={`flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded transition-colors duration-state-change ${
                isActive
                  ? "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm"
                  : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface"
              }`}
            >
              <span className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-title-lg"
                  style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  {it.icon}
                </span>
                <span className="rail-label font-label text-label-lg">{it.label}</span>
              </span>
              {badge > 0 && it.id === "now" && (
                  <span className="ml-auto inline-flex items-center justify-center h-5 min-w-5 px-1 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-mono text-mono-sm">
                    {badge}
                  </span>
                )}
                {dueBadge > 0 && it.id === "review" && (
                <span
                  data-component-id="badge-numeric"
                  className={`inline-flex items-center justify-center min-w-5 h-5 px-gutter-xs rounded-full tabular-nums ${
                    isActive
                      ? "bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-primary dark:text-dark-primary"
                      : "bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary"
                  }`}
                >
                  <span className="font-label text-label-sm">{dueBadge}</span>
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Study Streak Mini Card */}
      <div className="streak-card p-gutter-md rounded-md bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-xs">
        <div className="flex items-center justify-between">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Study Streak</span>
          <span
            className="material-symbols-outlined text-title-lg text-light-tertiary dark:text-dark-tertiary"
            style={{ fontVariationSettings: "'FILL' 1" }}
            aria-hidden="true"
          >
            local_fire_department
          </span>
        </div>
        <p className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
          {streakDays} {streakDays === 1 ? "Day" : "Days"}
        </p>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          {scenesCleared} {scenesCleared === 1 ? "scene" : "scenes"} cleared
        </p>
      </div>
    </aside>
  );
}
