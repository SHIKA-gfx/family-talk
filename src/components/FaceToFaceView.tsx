"use client";

import { useState } from "react";
import { RotateCw, Square, Volume2, X } from "lucide-react";
import type { EngineProvider, TranscriptItem, TranslatorState } from "@/lib/providers/types";
import type { ForeignLanguage } from "@/lib/prompts";
import { VoiceOrb } from "./VoiceOrb";

interface FaceToFaceViewProps {
  latestItem: TranscriptItem | null;
  state: TranslatorState;
  provider: EngineProvider;
  foreignLang: ForeignLanguage;
  audioLevel: number;
  onToggleRealtime: () => void;
  onForeignLangToggle: () => void;
  onReplay: (item: TranscriptItem) => void;
  onClose: () => void;
}

function getForeignStatus(state: TranslatorState, lang: ForeignLanguage): string {
  if (lang === "vi") {
    switch (state) {
      case "connecting":
        return "Đang kết nối...";
      case "listening":
        return "Xin mời nói · Đang nghe...";
      case "translating":
        return "Đang dịch...";
      case "speaking":
        return "Đang phát âm thanh...";
      default:
        return "Chạm nút giữa để bắt đầu";
    }
  }
  switch (state) {
    case "connecting":
      return "Connecting...";
    case "listening":
      return "Please speak · Listening...";
    case "translating":
      return "Translating...";
    case "speaking":
      return "Speaking...";
    default:
      return "Tap center button to begin";
  }
}

function getKoreanStatus(state: TranslatorState): string {
  switch (state) {
    case "connecting":
      return "통역기 연결 중...";
    case "listening":
      return "듣고 있어요 · 편하게 말씀하세요";
    case "translating":
      return "번역하는 중...";
    case "speaking":
      return "통역 음성 재생 중";
    default:
      return "가운데 오브를 눌러 통역을 시작하세요";
  }
}

export function FaceToFaceView({
  latestItem,
  state,
  provider,
  foreignLang,
  audioLevel,
  onToggleRealtime,
  onForeignLangToggle,
  onReplay,
  onClose,
}: FaceToFaceViewProps) {
  // Apple Translate pattern: toggle between Face-to-Face (180° inverted) and Side-by-Side (0° upright)
  const [invertedTop, setInvertedTop] = useState(true);
  const isActive = state !== "idle" && state !== "error";

  const foreignDisplay = latestItem
    ? latestItem.targetLang !== "ko"
      ? latestItem.translatedText
      : latestItem.sourceText
    : "";

  const koreanDisplay = latestItem
    ? latestItem.targetLang === "ko"
      ? latestItem.translatedText
      : latestItem.sourceText
    : "";

  return (
    <div className="fixed inset-0 z-40 grid grid-rows-[1fr_auto_1fr] bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Half — Local Speaker View (180° rotated by default, toggleable to 0° for side-by-side seating) */}
      <section
        className={`flex flex-col justify-between p-5 sm:p-8 safe-bottom bg-[var(--fx-tint)] overflow-y-auto transition-transform duration-300 ${
          invertedTop ? "rotate-180" : "safe-top"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm sm:text-base font-extrabold px-3 py-1 rounded-full bg-[var(--bg-surface)] text-[var(--fx-accent)] shadow-xs">
            {getForeignStatus(state, foreignLang)}
          </span>
          {latestItem && foreignDisplay && (
            <button
              type="button"
              onClick={() => onReplay(latestItem)}
              aria-label="Replay foreign text"
              className="w-11 h-11 rounded-full bg-[var(--bg-surface)] border border-[var(--fx-border)] flex items-center justify-center active:scale-90 shadow-xs"
            >
              <Volume2 className="w-5 h-5 text-[var(--fx-accent)]" />
            </button>
          )}
        </div>

        <div className="my-auto py-3">
          <p className="vi-safe font-extrabold text-[clamp(24px,5.4vw,44px)] text-[var(--text-primary)] tracking-tight">
            {foreignDisplay ||
              (foreignLang === "vi"
                ? "Xin chào! Tôi là máy phiên dịch."
                : "Hello! Ready to translate.")}
          </p>
        </div>

        <div className="text-xs font-extrabold text-[var(--fx-accent)] opacity-80">
          {foreignLang === "vi" ? "🇻🇳 Tiếng Việt" : "🇺🇸 English"}
        </div>
      </section>

      {/* Center Floating Liquid Glass Control Strip */}
      <div className="px-3 py-2.5 liquid-glass border-y flex items-center justify-between gap-2 shadow-md z-10">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setInvertedTop((v) => !v)}
            className="h-10 px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-extrabold flex items-center gap-1.5 active:scale-95"
            title="상단 화면 회전 전환 (마주보기 ↔ 나란히)"
          >
            <RotateCw className="w-3.5 h-3.5 text-[var(--ko-accent)]" />
            <span>{invertedTop ? "마주보기" : "나란히"}</span>
          </button>
          <span className="hidden sm:inline text-xs font-extrabold px-2.5 py-1 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] uppercase">
            {provider}
          </span>
        </div>

        {/* Center Voice Orb / Stop Pill */}
        <div className="flex items-center gap-2.5">
          <VoiceOrb
            state={state}
            level={audioLevel}
            size="sm"
            onClick={onToggleRealtime}
            ariaLabel={isActive ? "통역 정지" : "실시간 통역 시작"}
          />
          <button
            type="button"
            onClick={onToggleRealtime}
            className="h-11 px-4 rounded-full font-extrabold text-sm text-white flex items-center gap-1.5 shadow-sm active:scale-95 transition-transform"
            style={{
              backgroundColor: isActive ? "var(--state-danger)" : "var(--ko-accent)",
            }}
          >
            {isActive && <Square className="w-3.5 h-3.5 fill-current" />}
            <span>{isActive ? "멈추기" : "실시간 시작"}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onForeignLangToggle}
            className="h-10 px-3 rounded-full bg-[var(--fx-tint)] border border-[var(--fx-border)] text-xs font-extrabold text-[var(--fx-accent)]"
          >
            {foreignLang === "vi" ? "🇻🇳 베" : "🇺🇸 영"}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="대면 모드 닫기"
            className="h-10 w-10 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center active:scale-90"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Bottom Half — Korean Parents View */}
      <section className="flex flex-col justify-between p-5 sm:p-8 safe-bottom bg-[var(--ko-tint)] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm sm:text-base font-extrabold px-3 py-1 rounded-full bg-[var(--bg-surface)] text-[var(--ko-accent)] shadow-xs">
            {getKoreanStatus(state)}
          </span>
          {latestItem && koreanDisplay && (
            <button
              type="button"
              onClick={() => onReplay(latestItem)}
              aria-label="다시 듣기"
              className="w-11 h-11 rounded-full bg-[var(--bg-surface)] border border-[var(--ko-border)] flex items-center justify-center active:scale-90 shadow-xs"
            >
              <Volume2 className="w-5 h-5 text-[var(--ko-accent)]" />
            </button>
          )}
        </div>

        <div className="my-auto py-3">
          <p className="vi-safe font-extrabold text-[clamp(24px,5.4vw,44px)] text-[var(--text-primary)] tracking-tight">
            {koreanDisplay || "가운데 버튼을 누르고 편하게 말씀하시면 여기에 크게 표시됩니다."}
          </p>
        </div>

        <div className="text-xs font-extrabold text-[var(--ko-accent)] opacity-80">🇰🇷 한국어</div>
      </section>
    </div>
  );
}
