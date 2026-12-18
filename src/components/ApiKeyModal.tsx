"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
  Zap,
} from "lucide-react";

export interface StoredApiKeys {
  gemini: string;
  openai: string;
}

interface ApiKeyModalProps {
  open: boolean;
  initialKeys: StoredApiKeys;
  serverHasKeys: { gemini: boolean; openai: boolean };
  onSave: (keys: StoredApiKeys) => void;
  onUseOfflineOnly?: () => void;
  onClose: () => void;
}

type VerifyState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "ok"; message: string }
  | { status: "error"; message: string };

export function ApiKeyModal({
  open,
  initialKeys,
  serverHasKeys,
  onSave,
  onUseOfflineOnly,
  onClose,
}: ApiKeyModalProps) {
  const [geminiKey, setGeminiKey] = useState(initialKeys.gemini);
  const [openaiKey, setOpenaiKey] = useState(initialKeys.openai);
  const [showGemini, setShowGemini] = useState(false);
  const [showOpenai, setShowOpenai] = useState(false);

  const [geminiVerify, setGeminiVerify] = useState<VerifyState>({ status: "idle" });
  const [openaiVerify, setOpenaiVerify] = useState<VerifyState>({ status: "idle" });
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setGeminiKey(initialKeys.gemini);
      setOpenaiKey(initialKeys.openai);
      setGeminiVerify({ status: "idle" });
      setOpenaiVerify({ status: "idle" });
      setPasteNotice(null);
    }
  }, [open, initialKeys]);

  if (!open) return null;

  const hasAnyKey =
    Boolean(geminiKey.trim()) ||
    Boolean(openaiKey.trim()) ||
    serverHasKeys.gemini ||
    serverHasKeys.openai;

  const handlePaste = async (target: "gemini" | "openai") => {
    setPasteNotice(null);
    try {
      if (!navigator.clipboard?.readText) {
        throw new Error("clipboard-unavailable");
      }
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setPasteNotice("복사된 내용이 비어 있어요. 먼저 키를 복사해 주세요.");
        return;
      }
      if (target === "gemini") {
        setGeminiKey(text);
        setGeminiVerify({ status: "idle" });
      } else {
        setOpenaiKey(text);
        setOpenaiVerify({ status: "idle" });
      }
    } catch {
      setPasteNotice("입력창을 길게 눌러 '붙여넣기' 해 주세요 (Safari 보안 정책).");
    }
  };

  const handleVerify = async (provider: "gemini" | "openai") => {
    const key = (provider === "gemini" ? geminiKey : openaiKey).trim();
    const setVerify = provider === "gemini" ? setGeminiVerify : setOpenaiVerify;
    if (!key) {
      setVerify({ status: "error", message: "먼저 키를 입력해 주세요." });
      return;
    }

    setVerify({ status: "checking" });
    try {
      const res = await fetch("/api/keys/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey: key }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (res.ok && data.ok) {
        setVerify({ status: "ok", message: data.message || "키가 정상 확인되었어요!" });
      } else {
        setVerify({ status: "error", message: data.error || "키가 유효하지 않아요." });
      }
    } catch {
      setVerify({ status: "error", message: "네트워크 연결을 확인해 주세요." });
    }
  };

  const handleSaveClick = () => {
    onSave({
      gemini: geminiKey.trim(),
      openai: openaiKey.trim(),
    });
    onClose();
  };

  const handleClearAll = () => {
    setGeminiKey("");
    setOpenaiKey("");
    setGeminiVerify({ status: "idle" });
    setOpenaiVerify({ status: "idle" });
    onSave({ gemini: "", openai: "" });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[var(--bg-surface)] text-[var(--text-primary)] p-6 safe-bottom shadow-2xl border border-[var(--border-subtle)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)] mx-auto mb-4 sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-[16px] bg-[var(--ko-tint)] text-[var(--ko-accent)] flex items-center justify-center shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight">AI API 키 설정</h2>
              <p className="text-xs sm:text-sm font-semibold text-[var(--text-secondary)]">
                원하는 엔진 <strong>1개만 입력해도</strong> 바로 통역할 수 있어요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center shrink-0 active:scale-90"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {pasteNotice && (
          <div className="mb-3 px-3.5 py-2.5 rounded-[16px] bg-[var(--fx-tint)] border border-[var(--fx-border)] text-xs font-bold text-[var(--fx-accent)]">
            {pasteNotice}
          </div>
        )}

        <div className="space-y-4">
          {/* Card 1: Google Gemini */}
          <section className="p-4 rounded-[24px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[var(--ko-accent)]" />
                <div>
                  <h3 className="text-base font-extrabold flex items-center gap-1.5">
                    <span>Google Gemini</span>
                    <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[var(--ko-tint)] text-[var(--ko-accent)]">
                      저비용 추천
                    </span>
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    AI Studio에서 무료 테스트 가능 · 약전파/음성재생 통합
                  </p>
                </div>
              </div>
              {serverHasKeys.gemini && !geminiKey && (
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[var(--state-live-tint)] text-[var(--state-live)]">
                  서버 기본값 연결됨
                </span>
              )}
            </div>

            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 rounded-[15px] bg-[var(--bg-surface)] border border-[var(--ko-border)] text-[var(--ko-accent)] font-extrabold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
            >
              <span>Google AI Studio에서 API 키 발급/조회</span>
              <ExternalLink className="w-4 h-4" />
            </a>

            <div className="relative">
              <input
                type={showGemini ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                value={geminiKey}
                onChange={(e) => {
                  setGeminiKey(e.target.value);
                  setGeminiVerify({ status: "idle" });
                }}
                placeholder="AIzaSy... 키 붙여넣기"
                className="w-full h-12 pl-3.5 pr-11 rounded-[15px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--ko-accent)]"
              />
              <button
                type="button"
                onClick={() => setShowGemini((v) => !v)}
                aria-label="Gemini 키 보기 전환"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-secondary)] absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                {showGemini ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handlePaste("gemini")}
                className="h-10 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95"
              >
                <ClipboardPaste className="w-4 h-4 text-[var(--ko-accent)]" />
                <span>붙여넣기</span>
              </button>
              <button
                type="button"
                disabled={!geminiKey.trim() || geminiVerify.status === "checking"}
                onClick={() => handleVerify("gemini")}
                className="h-10 rounded-[14px] bg-[var(--ko-tint)] text-[var(--ko-accent)] text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-45"
              >
                {geminiVerify.status === "checking" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>연결 테스트</span>
              </button>
            </div>

            {geminiVerify.status === "ok" && (
              <p className="text-xs font-bold text-[var(--state-live)] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{geminiVerify.message}</span>
              </p>
            )}
            {geminiVerify.status === "error" && (
              <p className="text-xs font-bold text-[var(--state-danger)] flex items-center gap-1.5">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{geminiVerify.message}</span>
              </p>
            )}
          </section>

          {/* Card 2: OpenAI (ChatGPT) */}
          <section className="p-4 rounded-[24px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="w-5 h-5 text-[var(--fx-accent)]" />
                <div>
                  <h3 className="text-base font-extrabold">OpenAI (ChatGPT)</h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    WebRTC 안정성 우수 · Plus 구독과 별도 API 크레딧 필요
                  </p>
                </div>
              </div>
              {serverHasKeys.openai && !openaiKey && (
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[var(--state-live-tint)] text-[var(--state-live)]">
                  서버 기본값 연결됨
                </span>
              )}
            </div>

            <a
              href="https://platform.openai.com/api-keys"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-11 rounded-[15px] bg-[var(--bg-surface)] border border-[var(--fx-border)] text-[var(--fx-accent)] font-extrabold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
            >
              <span>OpenAI Platform에서 API 키 발급/조회</span>
              <ExternalLink className="w-4 h-4" />
            </a>

            <div className="relative">
              <input
                type={showOpenai ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                value={openaiKey}
                onChange={(e) => {
                  setOpenaiKey(e.target.value);
                  setOpenaiVerify({ status: "idle" });
                }}
                placeholder="sk-... 키 붙여넣기"
                className="w-full h-12 pl-3.5 pr-11 rounded-[15px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[var(--fx-accent)]"
              />
              <button
                type="button"
                onClick={() => setShowOpenai((v) => !v)}
                aria-label="OpenAI 키 보기 전환"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-[var(--text-secondary)] absolute right-1.5 top-1/2 -translate-y-1/2"
              >
                {showOpenai ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handlePaste("openai")}
                className="h-10 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95"
              >
                <ClipboardPaste className="w-4 h-4 text-[var(--fx-accent)]" />
                <span>붙여넣기</span>
              </button>
              <button
                type="button"
                disabled={!openaiKey.trim() || openaiVerify.status === "checking"}
                onClick={() => handleVerify("openai")}
                className="h-10 rounded-[14px] bg-[var(--fx-tint)] text-[var(--fx-accent)] text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-45"
              >
                {openaiVerify.status === "checking" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>연결 테스트</span>
              </button>
            </div>

            {openaiVerify.status === "ok" && (
              <p className="text-xs font-bold text-[var(--state-live)] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{openaiVerify.message}</span>
              </p>
            )}
            {openaiVerify.status === "error" && (
              <p className="text-xs font-bold text-[var(--state-danger)] flex items-center gap-1.5">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>{openaiVerify.message}</span>
              </p>
            )}
          </section>

          {/* Local Storage Privacy Notice */}
          <div className="flex items-start gap-2 text-xs text-[var(--text-secondary)] px-1">
            <ShieldCheck className="w-4 h-4 text-[var(--state-live)] shrink-0 mt-0.5" />
            <span>
              입력한 API 키는 <strong>이 기기 브라우저에만 자동 저장</strong>되며, 외부 DB에 저장되지
              않습니다.
            </span>
          </div>

          {/* Action Footer */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={!hasAnyKey}
              onClick={handleSaveClick}
              className="w-full h-14 rounded-[20px] text-white font-extrabold text-base shadow-lg active:scale-[0.98] transition-transform disabled:opacity-45"
              style={{
                background: "linear-gradient(135deg, var(--ko-accent), var(--ko-accent-deep))",
              }}
            >
              저장하고 통역 시작하기
            </button>

            <div className="flex items-center justify-between gap-2">
              {onUseOfflineOnly && (
                <button
                  type="button"
                  onClick={() => {
                    onUseOfflineOnly();
                    onClose();
                  }}
                  className="text-xs font-bold text-[var(--text-secondary)] py-2 px-2 underline underline-offset-4"
                >
                  키 없이 오프라인 회화만 먼저 보기
                </button>
              )}

              {(initialKeys.gemini || initialKeys.openai) && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="ml-auto text-xs font-bold text-[var(--state-danger)] py-2 px-2 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>저장된 키 삭제</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
