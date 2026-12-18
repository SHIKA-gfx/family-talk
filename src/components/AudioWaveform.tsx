"use client";

interface AudioWaveformProps {
  level: number; // 0..1
  colorVar?: string;
  active?: boolean;
}

const MULTIPLIERS = [0.45, 0.72, 0.95, 1.0, 0.92, 0.68, 0.42];

export function AudioWaveform({
  level,
  colorVar = "var(--state-live)",
  active = true,
}: AudioWaveformProps) {
  const clamped = Math.max(0, Math.min(1, level));

  return (
    <div className="flex items-center justify-center gap-1.5 h-7" aria-hidden="true">
      {MULTIPLIERS.map((m, idx) => {
        const pct = active ? Math.max(18, Math.round((0.18 + clamped * 0.82 * m) * 100)) : 16;
        return (
          <span
            key={idx}
            className="w-1.5 rounded-full transition-all duration-75"
            style={{
              height: `${pct}%`,
              backgroundColor: active ? colorVar : "var(--border-subtle)",
            }}
          />
        );
      })}
    </div>
  );
}
