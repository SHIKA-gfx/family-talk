"use client";

import { Maximize2, Volume2 } from "lucide-react";
import type { TranscriptItem } from "@/lib/providers/types";

interface HeroCardProps {
  item: TranscriptItem;
  replayingId: string | null;
  onReplay: (item: TranscriptItem) => void;
  onExpand: (item: TranscriptItem) => void;
}

const LANG_LABEL: Record<"ko" | "vi" | "en", string> = {
  ko: "🇰🇷 한국어",
  vi: "🇻🇳 베트남어",
  en: "🇺🇸 영어",
};

const PROVIDER_LABEL: Record<TranscriptItem["provider"], string> = {
  gemini: "Gemini",
  openai: "OpenAI",
  "http-fallback": "안전모드",
};

export function HeroCard({ item, replayingId, onReplay, onExpand }: HeroCardProps) {
  const isKoreanSpeaker = item.speaker === "ko";
  const isReplaying = replayingId === item.id;

  return (
    <article
      className="w-full rounded-3xl p-5 sm:p-6 border-2 shadow-sm transition-colors"
      style={{
        backgroundColor: isKoreanSpeaker ? "var(--ko-tint)" : "var(--fx-tint)",
        borderColor: isKoreanSpeaker ? "var(--ko-border)" : "var(--fx-border)",
      }}
    >
      {/* Card Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <span
          className="text-sm font-bold px-2.5 py-1 rounded-full"
          style={{
            backgroundColor: "var(--bg-surface)",
            color: isKoreanSpeaker ? "var(--ko-accent)" : "var(--fx-accent)",
          }}
        >
          {LANG_LABEL[item.sourceLang]} → {LANG_LABEL[item.targetLang]}
        </span>
        <span className="text-xs font-semibold text-[var(--text-secondary)]">
          {PROVIDER_LABEL[item.provider]}
        </span>
      </div>

      {/* Original Text (for speaker verification) */}
      {item.sourceText && (
        <p className="vi-safe text-[17px] sm:text-[19px] font-medium text-[var(--text-secondary)] pb-3 mb-3 border-b border-[var(--border-subtle)]">
          {item.sourceText}
        </p>
      )}

      {/* Hero Translated Text */}
      <p className="vi-safe text-[28px] sm:text-[34px] font-extrabold text-[var(--text-primary)] tracking-tight">
        {item.translatedText || "..."}
      </p>

      {/* Action Buttons (min 48px height, icon + Korean label) */}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={!item.translatedText || isReplaying}
          onClick={() => onReplay(item)}
          className="h-12 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-bold text-base flex items-center justify-center gap-2 active:scale-95 transition-transform disabled:opacity-50"
        >
          <Volume2
            className={`w-5 h-5 ${
              isReplaying ? "animate-pulse text-[var(--state-speaking)]" : "text-[var(--ko-accent)]"
            }`}
          />
          <span>{isReplaying ? "읽는 중..." : "다시 듣기"}</span>
        </button>

        <button
          type="button"
          disabled={!item.translatedText}
          onClick={() => onExpand(item)}
          className="h-12 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-bold text-base flex items-center justify-center gap-2 active:scale-95 transition-transform disabled:opacity-50"
        >
          <Maximize2 className="w-5 h-5 text-[var(--fx-accent)]" />
          <span>크게 보기</span>
        </button>
      </div>
    </article>
  );
}
