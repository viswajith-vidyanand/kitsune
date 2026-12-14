/**
 * ResizeHandles — real resizing for a frameless (decorations:false) window.
 *
 * Windows' invisible frame border is only a couple of pixels wide, which feels
 * broken. These eight handles widen the grab area and drive Tauri's
 * `startResizeDragging`, which performs a native resize-drag. Each handle is
 * 12px on the edges and 18px on the corners; the cursor matches the direction
 * so the affordance is honest.
 */
import { useEffect, useRef } from "react";
import { inTauri } from "../api/db";

type Dir = "North" | "South" | "East" | "West" | "NorthEast" | "NorthWest" | "SouthEast" | "SouthWest";

const HANDLES: { dir: Dir; cls: string; cursor: string; label: string }[] = [
  { dir: "North", cls: "rh-n", cursor: "ns-resize", label: "Resize from the top" },
  { dir: "South", cls: "rh-s", cursor: "ns-resize", label: "Resize from the bottom" },
  { dir: "East", cls: "rh-e", cursor: "ew-resize", label: "Resize from the right" },
  { dir: "West", cls: "rh-w", cursor: "ew-resize", label: "Resize from the left" },
  { dir: "NorthEast", cls: "rh-ne", cursor: "nesw-resize", label: "Resize from the top-right corner" },
  { dir: "NorthWest", cls: "rh-nw", cursor: "nwse-resize", label: "Resize from the top-left corner" },
  { dir: "SouthEast", cls: "rh-se", cursor: "nwse-resize", label: "Resize from the bottom-right corner" },
  { dir: "SouthWest", cls: "rh-sw", cursor: "nesw-resize", label: "Resize from the bottom-left corner" }
];

export function ResizeHandles() {
  const win = useRef<Awaited<ReturnType<typeof getWindow>> | null>(null);

  useEffect(() => {
    if (!inTauri()) return;
    let dead = false;
    void (async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        if (!dead) win.current = getCurrentWindow();
      } catch {
        /* browser preview — no window to resize */
      }
    })();
    return () => {
      dead = true;
    };
  }, []);

  return (
    <div aria-hidden="true">
      {HANDLES.map((h) => (
        <div
          key={h.dir}
          title={h.label}
          className={`resize-handle ${h.cls}`}
          style={{ cursor: h.cursor }}
          onPointerDown={(e) => {
            if (!win.current) return;
            e.preventDefault();
            void win.current.startResizeDragging(h.dir);
          }}
        />
      ))}
    </div>
  );
}

async function getWindow() {
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  return getCurrentWindow();
}