"use client";

import { ArrowLeftRight, Settings2, Sparkles, WifiOff, Zap } from "lucide-react";
import type { EngineProvider } from "@/lib/providers/types";
import type { ForeignLanguage } from "@/lib/prompts";

interface TopBarProps {
  provider: EngineProvider;
  availableProviders: { gemini: boolean; openai: boolean };
  foreignLang: ForeignLanguage;
  isOffline: boolean;
  onProviderChange: (next: EngineProvider) => void;
  onForeignLangToggle: () => void;
  onFaceToFaceOpen: () => void;
  onSettingsOpen: () => void;
}

export function TopBar({
  provider,
  availableProviders,
  foreignLang,
  isOffline,
  onProviderChange,
  onForeignLangToggle,
  onFaceToFaceOpen,
  onSettingsOpen,
}: TopBarProps) {
  return (
    <header className="w-full safe-top px-3 pb-2.5 border-b liquid-glass sticky top-0 z-30">
      <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
        {/* Dual Engine Switcher OR Offline Badge */}
        {isOffline ? (
          <div className="px-3 py-1.5 rounded-full bg-[var(--fx-tint)] border border-[var(--fx-border)] text-[var(--fx-accent)] text-sm font-extrabold flex items-center gap-1.5">
            <WifiOff className="w-4 h-4" />
            <span>오프라인</span>
          </div>
        ) : (
          <div
            className="inline-flex items-center p-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)] shadow-inner"
            role="group"
            aria-label="번역 엔진 선택"
          >
            <button
              type="button"
              onClick={() => onProviderChange("gemini")}
              className={`px-3 py-1.5 rounded-full text-xs sm:text-sm font-extrabold flex items-center gap-1 transition-all ${
                provider === "gemini"
                  ? "bg-[var(--ko-accent)] text-white shadow-sm"
                  : availableProviders.gemini
                  ? "text-[var(--text-secondary)]"
                  : "text-[var(--text-secondary)] opacity-45"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Gemini</span>
            </button>
            <button
              type="button"
              onClick={() => onProviderChange("openai")}
              className={`px-3 py-1.5 rounded-full text-xs sm:text-sm font-extrabold flex items-center gap-1 transition-all ${
                provider === "openai"
                  ? "bg-[var(--text-primary)] text-[var(--bg-surface)] shadow-sm"
                  : availableProviders.openai
                  ? "text-[var(--text-secondary)]"
                  : "text-[var(--text-secondary)] opacity-45"
              }`}
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>OpenAI</span>
            </button>
          </div>
        )}

        {/* Target Foreign Language Pill */}
        <button
          type="button"
          onClick={onForeignLangToggle}
          className="px-3.5 py-1.5 rounded-full bg-[var(--fx-tint)] border border-[var(--fx-border)] text-[var(--fx-accent)] font-extrabold text-sm flex items-center gap-1.5 active:scale-95 transition-transform shadow-xs"
          title="출력 외국어 전환 (베트남어 ↔ 영어)"
        >
          <span>{foreignLang === "vi" ? "🇻🇳" : "🇺🇸"}</span>
          <span>{foreignLang === "vi" ? "베트남어" : "영어"}</span>
        </button>

        {/* Face-to-Face & Settings */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onFaceToFaceOpen}
            className="h-9 px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-extrabold text-xs sm:text-sm flex items-center gap-1.5 active:scale-95 transition-transform shadow-xs"
          >
            <ArrowLeftRight className="w-4 h-4 text-[var(--ko-accent)]" />
            <span className="hidden sm:inline">마주보기</span>
          </button>
          <button
            type="button"
            onClick={onSettingsOpen}
            aria-label="설정 열기"
            className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center active:scale-95 transition-transform shadow-xs"
          >
            <Settings2 className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
