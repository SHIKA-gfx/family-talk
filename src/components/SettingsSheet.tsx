"use client";

import { Calculator, KeyRound, Moon, Sun, Type, Wifi, X } from "lucide-react";
import type { OpenAIQuality } from "@/lib/providers/types";
import type { SpeechRate } from "@/lib/prompts";

interface SettingsSheetProps {
  open: boolean;
  theme: "light" | "dark";
  largeText: boolean;
  speechRate: SpeechRate;
  openaiQuality: OpenAIQuality;
  useHttpTurnFallback: boolean;
  krwPer10kVnd: number;
  availableProviders: { gemini: boolean; openai: boolean };
  onThemeChange: (t: "light" | "dark") => void;
  onLargeTextChange: (v: boolean) => void;
  onSpeechRateChange: (r: SpeechRate) => void;
  onOpenAIQualityChange: (q: OpenAIQuality) => void;
  onHttpTurnFallbackChange: (v: boolean) => void;
  onExchangeRateChange: (krw: number) => void;
  onOpenApiKeys: () => void;
  onClose: () => void;
}

export function SettingsSheet({
  open,
  theme,
  largeText,
  speechRate,
  openaiQuality,
  useHttpTurnFallback,
  krwPer10kVnd,
  availableProviders,
  onThemeChange,
  onLargeTextChange,
  onSpeechRateChange,
  onOpenAIQualityChange,
  onHttpTurnFallbackChange,
  onExchangeRateChange,
  onOpenApiKeys,
  onClose,
}: SettingsSheetProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[var(--bg-surface)] text-[var(--text-primary)] p-6 safe-bottom shadow-2xl border border-[var(--border-subtle)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)] mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-5">
          <h2 className="text-xl font-extrabold">통역기 설정</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center active:scale-90"
            aria-label="설정 닫기"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* API Key Manager Shortcut */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenApiKeys();
            }}
            className="w-full p-4 rounded-[22px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform"
          >
            <div className="flex items-start gap-3">
              <KeyRound className="w-5 h-5 text-[var(--fx-accent)] shrink-0 mt-0.5" />
              <div>
                <p className="text-base font-extrabold">ChatGPT (OpenAI) 키 설정</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Gemini: {availableProviders.gemini ? "기본 상시 연결 ✓" : "환경변수 필요"} · OpenAI:{" "}
                  {availableProviders.openai ? "키 등록됨 ✓" : "선택 입력"}
                </p>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-full bg-[var(--fx-accent)] text-white text-xs font-extrabold shrink-0">
              {availableProviders.openai ? "변경" : "입력"}
            </span>
          </button>

          {/* Senior Extra-Large Typography Toggle */}
          <div className="p-4 rounded-[22px] bg-[var(--ko-tint)] border border-[var(--ko-border)] flex items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Type className="w-5 h-5 text-[var(--ko-accent)] shrink-0 mt-0.5" />
              <div>
                <p className="text-base font-extrabold text-[var(--ko-accent)]">
                  어르신 큰 글씨 모드
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  번역 글씨를 아주 크게 확대해 돋보기 없이도 편하게 봅니다
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={largeText}
              onClick={() => onLargeTextChange(!largeText)}
              className={`w-13 h-7.5 rounded-full transition-colors shrink-0 p-1 ${
                largeText ? "bg-[var(--ko-accent)]" : "bg-slate-400"
              }`}
            >
              <span
                className={`block w-5.5 h-5.5 rounded-full bg-white shadow-sm transition-transform ${
                  largeText ? "translate-x-5.5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Speech Rate */}
          <div>
            <p className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wide mb-2">
              음성 재생 속도
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "slow", label: "🐢 느리게" },
                  { id: "normal", label: "보통" },
                  { id: "fast", label: "빠르게" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSpeechRateChange(opt.id)}
                  className={`h-11 rounded-[16px] font-bold text-sm border transition-all ${
                    speechRate === opt.id
                      ? "bg-[var(--ko-accent)] text-white border-transparent shadow-sm"
                      : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5">
              팁: 카드에서 <strong>다시 듣기</strong>를 두 번 연속 누르면 일시적으로 느리게 읽어줘요.
            </p>
          </div>

          {/* Theme */}
          <div>
            <p className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wide mb-2">
              화면 밝기 테마
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onThemeChange("light")}
                className={`h-11 rounded-[16px] font-bold text-sm border flex items-center justify-center gap-2 ${
                  theme === "light"
                    ? "bg-[var(--ko-accent)] text-white border-transparent shadow-sm"
                    : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                }`}
              >
                <Sun className="w-4 h-4" />
                <span>야외 밝게 (추천)</span>
              </button>
              <button
                type="button"
                onClick={() => onThemeChange("dark")}
                className={`h-11 rounded-[16px] font-bold text-sm border flex items-center justify-center gap-2 ${
                  theme === "dark"
                    ? "bg-[var(--ko-accent)] text-white border-transparent shadow-sm"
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
            <p className="text-xs font-extrabold text-[var(--text-secondary)] uppercase tracking-wide mb-2">
              OpenAI 실시간 모델
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenAIQualityChange("mini")}
                className={`h-11 rounded-[16px] font-bold text-sm border ${
                  openaiQuality === "mini"
                    ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent shadow-sm"
                    : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                }`}
              >
                저비용 mini (추천)
              </button>
              <button
                type="button"
                onClick={() => onOpenAIQualityChange("hq")}
                className={`h-11 rounded-[16px] font-bold text-sm border ${
                  openaiQuality === "hq"
                    ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent shadow-sm"
                    : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                }`}
              >
                고품질 2.1
              </button>
            </div>
          </div>

          {/* Exchange Rate for Offline VND Converter */}
          <div className="p-3.5 rounded-[20px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Calculator className="w-5 h-5 text-[var(--fx-accent)] shrink-0" />
              <div>
                <p className="text-sm font-bold">오프라인 환율 (1만 동당)</p>
                <p className="text-xs text-[var(--text-secondary)]">10,000₫ 기준 한국 원화</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                inputMode="numeric"
                value={krwPer10kVnd}
                onChange={(e) =>
                  onExchangeRateChange(Math.max(100, Number(e.target.value) || 550))
                }
                className="w-20 h-9 px-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-right font-extrabold tabular-nums"
              />
              <span className="text-sm font-bold">원</span>
            </div>
          </div>

          {/* Weak-network HTTP Fallback */}
          <div className="p-3.5 rounded-[20px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Wifi className="w-5 h-5 text-[var(--fx-accent)] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold">버튼 통역: 약전파 안전 모드</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  바다·지하에서 인터넷이 약할 때 녹음 후 한 번에 번역
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={useHttpTurnFallback}
              onClick={() => onHttpTurnFallbackChange(!useHttpTurnFallback)}
              className={`w-12 h-7 rounded-full transition-colors shrink-0 p-1 ${
                useHttpTurnFallback ? "bg-[var(--state-live)]" : "bg-slate-400"
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  useHttpTurnFallback ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed pt-1">
            💡 <strong>오프라인 팁:</strong> 회화·문장 조립·환산기는 인터넷 없이 100% 작동합니다.
            오프라인에서 긴 자유 문장이 필요할 땐 iPhone 기본 <strong>&apos;번역&apos; 앱</strong>에
            베트남어 오프라인 팩을 미리 받아 두시면 완벽합니다.
          </p>
        </div>
      </div>
    </div>
  );
}
