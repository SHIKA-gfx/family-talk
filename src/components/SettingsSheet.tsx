"use client";

import { Moon, Sun, Wifi, X } from "lucide-react";
import type { OpenAIQuality } from "@/lib/providers/types";
import type { SpeechRate } from "@/lib/prompts";

interface SettingsSheetProps {
  open: boolean;
  theme: "light" | "dark";
  speechRate: SpeechRate;
  openaiQuality: OpenAIQuality;
  useHttpTurnFallback: boolean;
  onThemeChange: (t: "light" | "dark") => void;
  onSpeechRateChange: (r: SpeechRate) => void;
  onOpenAIQualityChange: (q: OpenAIQuality) => void;
  onHttpTurnFallbackChange: (v: boolean) => void;
  onClose: () => void;
}

export function SettingsSheet({
  open,
  theme,
  speechRate,
  openaiQuality,
  useHttpTurnFallback,
  onThemeChange,
  onSpeechRateChange,
  onOpenAIQualityChange,
  onHttpTurnFallbackChange,
  onClose,
}: SettingsSheetProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--text-primary)] p-6 safe-bottom shadow-2xl border border-[var(--border-subtle)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-extrabold">통역기 설정</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[var(--bg-subtle)] flex items-center justify-center"
            aria-label="설정 닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-5">
          {/* Speech Rate */}
          <div>
            <p className="text-sm font-bold text-[var(--text-secondary)] mb-2">음성 재생 속도</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "slow", label: "느리게" },
                  { id: "normal", label: "보통" },
                  { id: "fast", label: "빠르게" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSpeechRateChange(opt.id)}
                  className={`h-11 rounded-xl font-bold text-base border ${
                    speechRate === opt.id
                      ? "bg-[var(--ko-accent)] text-white border-[var(--ko-accent)]"
                      : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Theme */}
          <div>
            <p className="text-sm font-bold text-[var(--text-secondary)] mb-2">화면 밝기 테마</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onThemeChange("light")}
                className={`h-11 rounded-xl font-bold text-base border flex items-center justify-center gap-2 ${
                  theme === "light"
                    ? "bg-[var(--ko-accent)] text-white border-[var(--ko-accent)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>야외 밝게</span>
              </button>
              <button
                type="button"
                onClick={() => onThemeChange("dark")}
                className={`h-11 rounded-xl font-bold text-base border flex items-center justify-center gap-2 ${
                  theme === "dark"
                    ? "bg-[var(--ko-accent)] text-white border-[var(--ko-accent)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                }`}
              >
                <Moon className="w-4 h-4" />
                <span>야간 어둡게</span>
              </button>
            </div>
          </div>

          {/* OpenAI Quality */}
          <div>
            <p className="text-sm font-bold text-[var(--text-secondary)] mb-2">OpenAI 모델 선택</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenAIQualityChange("mini")}
                className={`h-11 rounded-xl font-bold text-sm border ${
                  openaiQuality === "mini"
                    ? "bg-[var(--ko-accent)] text-white border-[var(--ko-accent)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                }`}
              >
                저비용 mini (추천)
              </button>
              <button
                type="button"
                onClick={() => onOpenAIQualityChange("hq")}
                className={`h-11 rounded-xl font-bold text-sm border ${
                  openaiQuality === "hq"
                    ? "bg-[var(--ko-accent)] text-white border-[var(--ko-accent)]"
                    : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                }`}
              >
                고품질 2.1
              </button>
            </div>
          </div>

          {/* Weak-network HTTP Fallback for Button Mode */}
          <div className="p-3.5 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Wifi className="w-5 h-5 text-[var(--fx-accent)] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold">눌러서 통역: 약전파 안전 모드</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  호핑투어·지하 등 인터넷이 약할 때 녹음 후 한 번에 번역(Gemini HTTP)
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={useHttpTurnFallback}
              onClick={() => onHttpTurnFallbackChange(!useHttpTurnFallback)}
              className={`w-12 h-7 rounded-full transition-colors shrink-0 p-1 ${
                useHttpTurnFallback ? "bg-[var(--state-live)]" : "bg-gray-400"
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  useHttpTurnFallback ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1">
            💡 <strong>아이폰 앱처럼 쓰기:</strong> Safari 하단 공유 버튼 →{" "}
            <strong>홈 화면에 추가</strong>를 누르면 전체화면 앱으로 실행됩니다.
          </p>
        </div>
      </div>
    </div>
  );
}
