"use client";

import { Maximize2, Star, Volume2 } from "lucide-react";
import type { TranscriptItem } from "@/lib/providers/types";

interface HeroCardProps {
  item: TranscriptItem;
  largeText: boolean;
  replayingId: string | null;
  slowHintId: string | null;
  isFavorite: boolean;
  onReplay: (item: TranscriptItem) => void;
  onExpand: (item: TranscriptItem) => void;
  onToggleFavorite: (item: TranscriptItem) => void;
}

const LANG_LABEL: Record<"ko" | "vi" | "en", string> = {
  ko: "🇰🇷 한국어",
  vi: "🇻🇳 베트남어",
  en: "🇺🇸 영어",
};

const PROVIDER_LABEL: Record<TranscriptItem["provider"], string> = {
  gemini: "✦ Gemini",
  openai: "⚡ OpenAI",
  "http-fallback": "약전파 안전모드",
  offline: "오프라인",
};

export function HeroCard({
  item,
  largeText,
  replayingId,
  slowHintId,
  isFavorite,
  onReplay,
  onExpand,
  onToggleFavorite,
}: HeroCardProps) {
  const isKoreanSpeaker = item.speaker === "ko";
  const isReplaying = replayingId === item.id;
  const isSlowNext = slowHintId === item.id;

  return (
    <article
      className="w-full rounded-[28px] overflow-hidden ceramic-card border transition-all"
      style={{
        borderColor: isKoreanSpeaker ? "var(--ko-border)" : "var(--fx-border)",
      }}
    >
      {/* Top Semantic Accent Ribbon */}
      <div
        className="h-1.5 w-full"
        style={{
          background: isKoreanSpeaker
            ? "linear-gradient(90deg, var(--ko-accent), #38bdf8)"
            : "linear-gradient(90deg, var(--fx-accent), #fb923c)",
        }}
      />

      <div className="p-5 sm:p-6">
        {/* Card Header */}
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="flex items-center gap-2">
            <span
              className="text-xs sm:text-sm font-extrabold px-3 py-1 rounded-full"
              style={{
                backgroundColor: isKoreanSpeaker ? "var(--ko-tint)" : "var(--fx-tint)",
                color: isKoreanSpeaker ? "var(--ko-accent)" : "var(--fx-accent)",
              }}
            >
              {LANG_LABEL[item.sourceLang]} → {LANG_LABEL[item.targetLang]}
            </span>
            <span className="text-xs font-bold text-[var(--text-secondary)]">
              {PROVIDER_LABEL[item.provider]}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onToggleFavorite(item)}
            aria-label={isFavorite ? "즐겨찾기 해제" : "즐겨찾기 저장"}
            className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center active:scale-90 transition-transform"
          >
            <Star
              className="w-5 h-5 transition-colors"
              style={{
                color: isFavorite ? "var(--state-gold)" : "var(--text-secondary)",
                fill: isFavorite ? "var(--state-gold)" : "none",
              }}
            />
          </button>
        </div>

        {/* Source Text Verification (Papago/Apple best practice) */}
        {item.sourceText && (
          <p
            className={`vi-safe font-medium text-[var(--text-secondary)] pb-3.5 mb-3.5 border-b border-[var(--border-subtle)] ${
              largeText ? "text-[19px] sm:text-[21px]" : "text-[16px] sm:text-[18px]"
            }`}
          >
            {item.sourceText}
          </p>
        )}

        {/* Hero Translated Text — Tap text directly to replay (Papago pattern) */}
        <button
          type="button"
          onClick={() => onReplay(item)}
          className="w-full text-left focus:outline-none active:opacity-80 transition-opacity"
          title="터치하면 다시 읽어드려요 (연속 터치 시 느리게)"
        >
          <p
            className={`vi-safe font-extrabold text-[var(--text-primary)] tracking-tight ${
              largeText
                ? "text-[34px] sm:text-[42px]"
                : "text-[28px] sm:text-[34px]"
            }`}
          >
            {item.translatedText || "..."}
          </p>
        </button>

        {item.pronunciation && (
          <p className="mt-2 text-sm sm:text-base font-bold text-[var(--ko-accent)]">
            발음: {item.pronunciation}
          </p>
        )}

        {/* Concentric Inner Action Buttons (min 50px height) */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={!item.translatedText || isReplaying}
            onClick={() => onReplay(item)}
            className="h-[52px] rounded-[18px] font-extrabold text-base flex items-center justify-center gap-2 active:scale-[0.97] transition-all disabled:opacity-50"
            style={{
              backgroundColor: isKoreanSpeaker ? "var(--ko-tint)" : "var(--fx-tint)",
              color: isKoreanSpeaker ? "var(--ko-accent)" : "var(--fx-accent)",
            }}
          >
            <Volume2 className={`w-5 h-5 ${isReplaying ? "animate-pulse" : ""}`} />
            <span>
              {isReplaying
                ? "읽는 중..."
                : isSlowNext
                ? "🐢 느리게 듣기"
                : "다시 듣기"}
            </span>
          </button>

          <button
            type="button"
            disabled={!item.translatedText}
            onClick={() => onExpand(item)}
            className="h-[52px] rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] font-extrabold text-base flex items-center justify-center gap-2 active:scale-[0.97] transition-all disabled:opacity-50"
          >
            <Maximize2 className="w-5 h-5 text-[var(--text-primary)]" />
            <span>크게 보기</span>
          </button>
        </div>
      </div>
    </article>
  );
}
