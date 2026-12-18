"use client";

import { Mic, Square, Volume2, X } from "lucide-react";
import type { EngineProvider, TranscriptItem, TranslatorState } from "@/lib/providers/types";
import type { ForeignLanguage } from "@/lib/prompts";
import { AudioWaveform } from "./AudioWaveform";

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
        return "Chạm nút để bắt đầu phiên dịch";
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
      return "Tap start to translate";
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
      return "가운데 버튼을 눌러 통역을 시작하세요";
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
      {/* Top Half (180° rotated for local speaker — ideal for iPhone Duo 7.6" unfolded / tent mode) */}
      <section className="rotate-180 flex flex-col justify-between p-5 sm:p-8 safe-bottom bg-[var(--fx-tint)] border-t border-[var(--fx-border)] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm sm:text-base font-bold text-[var(--fx-accent)]">
            {getForeignStatus(state, foreignLang)}
          </span>
          {latestItem && foreignDisplay && (
            <button
              type="button"
              onClick={() => onReplay(latestItem)}
              aria-label="Replay foreign text"
              className="w-11 h-11 rounded-xl bg-[var(--bg-surface)] border border-[var(--fx-border)] flex items-center justify-center active:scale-95"
            >
              <Volume2 className="w-5 h-5 text-[var(--fx-accent)]" />
            </button>
          )}
        </div>

        <div className="my-auto py-3">
          <p className="vi-safe font-extrabold text-[clamp(24px,5.2vw,42px)] text-[var(--text-primary)]">
            {foreignDisplay || (foreignLang === "vi" ? "Xin chào! Tôi là máy phiên dịch." : "Hello! Ready to translate.")}
          </p>
        </div>

        <div className="text-xs font-semibold text-[var(--text-secondary)]">
          {foreignLang === "vi" ? "🇻🇳 Tiếng Việt" : "🇺🇸 English"}
        </div>
      </section>

      {/* Center Slim Control Strip */}
      <div className="px-3 py-2.5 bg-[var(--bg-surface)] border-y-2 border-[var(--border-subtle)] flex items-center justify-between gap-2 shadow-sm">
        <span className="text-xs font-extrabold px-2 py-1 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-secondary)] uppercase">
          {provider}
        </span>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleRealtime}
            className="h-12 px-5 rounded-2xl font-extrabold text-base text-white flex items-center gap-2 shadow-md active:scale-95 transition-transform"
            style={{
              backgroundColor: isActive ? "var(--state-danger)" : "var(--ko-accent)",
            }}
          >
            {isActive ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}
            <span>{isActive ? "정지" : "실시간 시작"}</span>
          </button>
          {isActive && <AudioWaveform level={audioLevel} active={state === "listening"} />}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onForeignLangToggle}
            className="h-10 px-2.5 rounded-xl bg-[var(--fx-tint)] border border-[var(--fx-border)] text-sm font-bold text-[var(--fx-accent)]"
          >
            {foreignLang === "vi" ? "🇻🇳 베" : "🇺🇸 영"}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="마주보기 닫기"
            className="h-10 w-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Bottom Half (upright for Korean parents) */}
      <section className="flex flex-col justify-between p-5 sm:p-8 safe-bottom bg-[var(--ko-tint)] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm sm:text-base font-bold text-[var(--ko-accent)]">
            {getKoreanStatus(state)}
          </span>
          {latestItem && koreanDisplay && (
            <button
              type="button"
              onClick={() => onReplay(latestItem)}
              aria-label="다시 듣기"
              className="w-11 h-11 rounded-xl bg-[var(--bg-surface)] border border-[var(--ko-border)] flex items-center justify-center active:scale-95"
            >
              <Volume2 className="w-5 h-5 text-[var(--ko-accent)]" />
            </button>
          )}
        </div>

        <div className="my-auto py-3">
          <p className="vi-safe font-extrabold text-[clamp(24px,5.2vw,42px)] text-[var(--text-primary)]">
            {koreanDisplay || "가운데 파란 버튼을 누르고 말씀하시면 여기에 크게 표시됩니다."}
          </p>
        </div>

        <div className="text-xs font-semibold text-[var(--text-secondary)]">🇰🇷 한국어</div>
      </section>
    </div>
  );
}
