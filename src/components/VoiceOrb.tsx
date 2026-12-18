"use client";

import { Loader2, Mic, Sparkles, Volume2 } from "lucide-react";
import type { TranslatorState } from "@/lib/providers/types";

interface VoiceOrbProps {
  state: TranslatorState;
  level: number; // 0..1
  size?: "sm" | "md" | "lg";
  onClick?: () => void;
  ariaLabel?: string;
}

const SIZE_MAP = {
  sm: { box: "w-11 h-11", icon: "w-4.5 h-4.5" },
  md: { box: "w-16 h-16", icon: "w-6 h-6" },
  lg: { box: "w-28 h-28", icon: "w-10 h-10" },
};

export function VoiceOrb({
  state,
  level,
  size = "lg",
  onClick,
  ariaLabel = "음성 통역 오브",
}: VoiceOrbProps) {
  const dims = SIZE_MAP[size];
  const clamped = Math.max(0, Math.min(1, level));
  const dynamicScale = state === "listening" ? 1 + clamped * 0.18 : 1;

  const gradient =
    state === "listening"
      ? "conic-gradient(from 120deg, #059669, #10b981, #34d399, #0ea5e9, #059669)"
      : state === "speaking"
      ? "conic-gradient(from 90deg, #4f46e5, #818cf8, #a855f7, #3b82f6, #4f46e5)"
      : state === "translating" || state === "connecting"
      ? "conic-gradient(from 0deg, #f97316, #fbbf24, #3b82f6, #f97316)"
      : state === "error"
      ? "conic-gradient(from 0deg, #dc2626, #f87171, #ef4444, #dc2626)"
      : "conic-gradient(from 160deg, #1d4ed8, #3b82f6, #0ea5e9, #ea580c, #1d4ed8)";

  const glowColor =
    state === "listening"
      ? "rgba(16, 185, 129, 0.36)"
      : state === "speaking"
      ? "rgba(99, 102, 241, 0.38)"
      : state === "translating" || state === "connecting"
      ? "rgba(249, 115, 22, 0.32)"
      : "rgba(29, 78, 216, 0.28)";

  const innerContent = (
    <div className={`relative ${dims.box} flex items-center justify-center select-none`}>
      {/* Ambient Outer Glow */}
      <div
        className="absolute inset-0 rounded-full blur-xl transition-all duration-150 pointer-events-none"
        style={{
          background: glowColor,
          transform: `scale(${state === "listening" ? 1.15 + clamped * 0.35 : 1.05})`,
        }}
      />

      {/* Ripple Ring when Listening or Speaking */}
      {(state === "listening" || state === "speaking") && (
        <span
          className="absolute inset-0 rounded-full border-2 animate-pulse-ring pointer-events-none"
          style={{
            borderColor: state === "listening" ? "var(--state-live)" : "var(--state-speaking)",
          }}
        />
      )}

      {/* Fluid Core Sphere */}
      <div
        className={`relative w-full h-full rounded-full overflow-hidden flex items-center justify-center shadow-lg transition-transform duration-100 ${
          state === "idle" ? "animate-orb-breathe" : ""
        }`}
        style={{
          transform: `scale(${dynamicScale})`,
          boxShadow: `inset 0 2px 6px rgba(255,255,255,0.45), 0 8px 24px -6px ${glowColor}`,
        }}
      >
        <div
          className={`absolute -inset-2 ${
            state === "connecting" || state === "translating" || state === "speaking"
              ? "animate-orb-spin"
              : ""
          }`}
          style={{ background: gradient }}
        />
        {/* Specular Liquid Glass Highlight */}
        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 32% 24%, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.08) 42%, rgba(0,0,0,0.16) 100%)",
          }}
        />

        {/* Center Crisp Icon */}
        <div className="relative z-10 text-white drop-shadow-sm">
          {state === "connecting" || state === "translating" ? (
            <Loader2 className={`${dims.icon} animate-spin`} />
          ) : state === "speaking" ? (
            <Volume2 className={dims.icon} />
          ) : state === "listening" ? (
            <Mic className={dims.icon} />
          ) : (
            <Sparkles className={dims.icon} />
          )}
        </div>
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className="rounded-full focus:outline-none active:scale-95 transition-transform"
      >
        {innerContent}
      </button>
    );
  }

  return innerContent;
}
