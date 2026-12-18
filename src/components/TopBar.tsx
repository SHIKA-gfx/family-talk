"use client";

import { ArrowLeftRight, Settings2, Sparkles, Zap } from "lucide-react";
import type { EngineProvider } from "@/lib/providers/types";
import type { ForeignLanguage } from "@/lib/prompts";

interface TopBarProps {
  provider: EngineProvider;
  availableProviders: { gemini: boolean; openai: boolean };
  foreignLang: ForeignLanguage;
  onProviderChange: (next: EngineProvider) => void;
  onForeignLangToggle: () => void;
  onFaceToFaceOpen: () => void;
  onSettingsOpen: () => void;
}

export function TopBar({
  provider,
  availableProviders,
  foreignLang,
  onProviderChange,
  onForeignLangToggle,
  onFaceToFaceOpen,
  onSettingsOpen,
}: TopBarProps) {
  return (
    <header className="w-full safe-top px-3 pb-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
        {/* Dual Engine Switcher */}
        <div
          className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)]"
          role="group"
          aria-label="번역 엔진 선택"
        >
          <button
            type="button"
            onClick={() => onProviderChange("gemini")}
            className={`px-2.5 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1 transition-all ${
              provider === "gemini"
                ? "bg-[var(--ko-accent)] text-white shadow-sm"
                : availableProviders.gemini
                ? "text-[var(--text-secondary)]"
                : "text-[var(--text-secondary)] opacity-50"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Gemini</span>
          </button>
          <button
            type="button"
            onClick={() => onProviderChange("openai")}
            className={`px-2.5 py-1.5 rounded-lg text-sm font-bold flex items-center gap-1 transition-all ${
              provider === "openai"
                ? "bg-[var(--text-primary)] text-[var(--bg-surface)] shadow-sm"
                : availableProviders.openai
                ? "text-[var(--text-secondary)]"
                : "text-[var(--text-secondary)] opacity-50"
            }`}
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>OpenAI</span>
          </button>
        </div>

        {/* Target Foreign Language Toggle */}
        <button
          type="button"
          onClick={onForeignLangToggle}
          className="px-3 py-1.5 rounded-xl bg-[var(--fx-tint)] border border-[var(--fx-border)] text-[var(--fx-accent)] font-bold text-sm sm:text-base flex items-center gap-1.5 active:scale-95 transition-transform"
          title="한국어로 말할 때 번역할 외국어 전환"
        >
          <span>{foreignLang === "vi" ? "🇻🇳" : "🇺🇸"}</span>
          <span className="hidden xs:inline sm:inline">
            {foreignLang === "vi" ? "베트남어" : "영어"}
          </span>
          <span className="inline xs:hidden sm:hidden">
            {foreignLang === "vi" ? "베트남" : "영어"}
          </span>
        </button>

        {/* Face-to-Face & Settings */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onFaceToFaceOpen}
            className="px-2.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-bold text-sm flex items-center gap-1 active:scale-95 transition-transform"
          >
            <ArrowLeftRight className="w-4 h-4 text-[var(--ko-accent)]" />
            <span className="hidden sm:inline">마주보기</span>
          </button>
          <button
            type="button"
            onClick={onSettingsOpen}
            aria-label="설정 열기"
            className="w-9 h-9 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-center active:scale-95 transition-transform"
          >
            <Settings2 className="w-4.5 h-4.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
