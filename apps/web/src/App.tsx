import { useState } from "react";
import { TitleBar } from "./components/TitleBar";
import { AppRail } from "./components/AppRail";
import { SettingHintChip } from "./components/SettingHintChip";

/**
 * Step 0 shell â€” placeholder screens for the owner to build on (ui-spec.md).
 * This scaffold proves: tokens, theme system, motion tokens, import boundary,
 * the Â§18 hover-hint contract, and the engine dev proxy.
 */
export function App() {
  const [view, setView] = useState("setup");
  return (
    <div className="app-grid">
      <TitleBar status="engine idle" />
      <AppRail active={view} onNavigate={setView} />
      <main className="content">
        <div className="mx-auto max-w-[720px] p-8">
          <h1 className="mb-1 text-[22px] font-semibold">Phase 0 â€” Setup</h1>
          <p className="mb-6 text-[13px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>
            Scaffold standing. Owner builds the onboarding arc here: sprite intro â†’
            pick your room â†’ guided setup. Hover any chip below to see the Â§18 hint contract.
          </p>
          <section className="card p-5">
            <h2 className="mb-3 text-[13px] font-semibold">Quick setup checklist</h2>
            <div className="flex flex-wrap gap-2">
              <SettingHintChip id="ctx" />
              <SettingHintChip id="model.size" />
              <SettingHintChip id="whisper" />
            </div>
          </section>
          <p className="mt-4 text-[11px]" style={{ color: "var(--color-dark-on-surface-variant)" }}>
            Theme: midnight-loft (A). More themes land as folders under{" "}
            <code className="gauge">themes/</code> â€” ui-spec Â§17.
          </p>
        </div>
      </main>
    </div>
  );
}
