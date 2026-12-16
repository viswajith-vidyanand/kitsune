/**
 * Slider — a native range input (keyboard + screen-reader accessible by
 * construction) dressed in the Kitsune design tokens: filled fox track, ticks
 * at the discrete stops, and labels that highlight the active stop.
 *
 * Built on `input[type=range]` deliberately rather than a JS pointer widget:
 * the platform already gives us arrow keys, Home/End, and the ARIA slider role
 * for free, and that is what stays correct even if a component library can't.
 */
import { useId } from "react";

export interface SliderStep {
  value: number;
  label: string;
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  steps,
  onChange,
  label,
  valueLabel,
  hint
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  /** discrete stops shown as ticks with labels */
  steps?: SliderStep[];
  onChange: (value: number) => void;
  label: string;
  valueLabel?: string;
  hint?: string;
}) {
  const id = useId();
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const ticks = steps ?? [];

  return (
    <div className="flex flex-col gap-gutter-sm">
      <div className="flex items-center justify-between gap-gutter-sm">
        <label htmlFor={id} className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
          {label}
        </label>
        {valueLabel && <span className="font-mono text-mono-md text-light-primary dark:text-dark-primary tabular-nums">{valueLabel}</span>}
      </div>

      <div className="relative pt-gutter-xs pb-gutter-lg">
        {/* track */}
        <div className="relative h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
          <div
            className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-state-change ease-state-change"
            style={{ width: `${pct}%`, background: "var(--color-fox)" }}
          />
        </div>

        {/* discrete ticks */}
        {ticks.length > 0 && (
          <div className="absolute inset-x-0 top-0 h-2.5 pointer-events-none" aria-hidden="true">
            {ticks.map((t) => {
              const tp = max > min ? ((t.value - min) / (max - min)) * 100 : 0;
              return (
                <span
                  key={t.value}
                  className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full"
                  style={{
                    left: `${tp}%`,
                    background: t.value <= value ? "rgba(255,255,255,.85)" : "var(--color-light-outline)"
                  }}
                />
              );
            })}
          </div>
        )}

        {/* the real control sits on top, transparent, so native behaviour wins */}
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="kitsune-range absolute inset-0 w-full h-2.5 appearance-none bg-transparent cursor-pointer"
        />

        {ticks.length > 0 && (
          <div className="absolute inset-x-0 top-4 flex justify-between pointer-events-none" aria-hidden="true">
            {ticks.map((t) => (
              <span
                key={t.value}
                className="font-label text-label-sm transition-colors duration-state-change"
                style={{ color: t.value === value ? "var(--color-light-primary)" : "var(--color-light-on-surface-variant)" }}
              >
                {t.label}
              </span>
            ))}
          </div>
        )}
      </div>

      {hint && <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{hint}</p>}
    </div>
  );
}