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

interface ApiKeyModalProps {
  open: boolean;
  initialOpenAIKey: string;
  serverHasGemini: boolean;
  serverHasOpenAI: boolean;
  onSaveOpenAIKey: (key: string) => void;
  onClose: () => void;
}

type VerifyState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "ok"; message: string }
  | { status: "error"; message: string };

export function ApiKeyModal({
  open,
  initialOpenAIKey,
  serverHasGemini,
  serverHasOpenAI,
  onSaveOpenAIKey,
  onClose,
}: ApiKeyModalProps) {
  const [openaiKey, setOpenaiKey] = useState(initialOpenAIKey);
  const [showOpenai, setShowOpenai] = useState(false);
  const [verify, setVerify] = useState<VerifyState>({ status: "idle" });
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setOpenaiKey(initialOpenAIKey);
      setVerify({ status: "idle" });
      setPasteNotice(null);
    }
  }, [open, initialOpenAIKey]);

  if (!open) return null;

  const handlePaste = async () => {
    setPasteNotice(null);
    try {
      if (!navigator.clipboard?.readText) throw new Error("unavailable");
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setPasteNotice("복사된 내용이 비어 있어요. 먼저 OpenAI 키를 복사해 주세요.");
        return;
      }
      setOpenaiKey(text);
      setVerify({ status: "idle" });
    } catch {
      setPasteNotice("입력창을 길게 눌러 '붙여넣기' 해 주세요 (Safari 보안 정책).");
    }
  };

  const handleVerify = async () => {
    const key = openaiKey.trim();
    if (!key) {
      setVerify({ status: "error", message: "먼저 OpenAI API 키를 입력해 주세요." });
      return;
    }

    setVerify({ status: "checking" });
    try {
      const res = await fetch("/api/keys/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "openai", apiKey: key }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (res.ok && data.ok) {
        setVerify({ status: "ok", message: data.message || "OpenAI API 키가 정상 확인되었어요!" });
      } else {
        setVerify({ status: "error", message: data.error || "키가 유효하지 않아요." });
      }
    } catch {
      setVerify({ status: "error", message: "네트워크 연결을 확인해 주세요." });
    }
  };

  const handleSave = () => {
    onSaveOpenAIKey(openaiKey.trim());
    onClose();
  };

  const handleRemove = () => {
    setOpenaiKey("");
    setVerify({ status: "idle" });
    onSaveOpenAIKey("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-[32px] sm:rounded-[32px] bg-[var(--bg-surface)] text-[var(--text-primary)] p-6 safe-bottom shadow-2xl border border-[var(--border-subtle)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)] mx-auto mb-4 sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-[16px] bg-[var(--fx-tint)] text-[var(--fx-accent)] flex items-center justify-center shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black tracking-tight">ChatGPT (OpenAI) 키 설정</h2>
              <p className="text-xs sm:text-sm font-semibold text-[var(--text-secondary)]">
                Gemini는 기본 상시 연결 · ChatGPT를 원할 때만 입력하세요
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

        {/* Always-on Gemini Status Card */}
        <div
          className="mb-4 p-3.5 rounded-[20px] border flex items-center justify-between gap-3"
          style={{
            backgroundColor: serverHasGemini ? "var(--state-live-tint)" : "var(--state-danger-tint)",
            borderColor: serverHasGemini ? "var(--state-live)" : "var(--state-danger)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles
              className="w-5 h-5 shrink-0"
              style={{ color: serverHasGemini ? "var(--state-live)" : "var(--state-danger)" }}
            />
            <div>
              <p className="text-sm font-extrabold">
                Google Gemini {serverHasGemini ? "기본 연결됨 ✓" : "환경변수 미설정"}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                {serverHasGemini
                  ? "별도 키 입력 없이 바로 실시간·버튼 통역을 쓸 수 있어요."
                  : "Vercel 환경변수(GEMINI_API_KEY)에 키를 등록하면 상시 연결됩니다."}
              </p>
            </div>
          </div>
        </div>

        {pasteNotice && (
          <div className="mb-3 px-3.5 py-2.5 rounded-[16px] bg-[var(--fx-tint)] border border-[var(--fx-border)] text-xs font-bold text-[var(--fx-accent)]">
            {pasteNotice}
          </div>
        )}

        {/* OpenAI BYOK Input Card */}
        <section className="p-4 rounded-[24px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-[var(--fx-accent)]" />
              <div>
                <h3 className="text-base font-extrabold">OpenAI (ChatGPT) API 키</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Plus 구독과 별도로 API 플랫폼 키가 필요해요
                </p>
              </div>
            </div>
            {serverHasOpenAI && !openaiKey && (
              <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[var(--state-live-tint)] text-[var(--state-live)]">
                서버 기본값 있음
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
                setVerify({ status: "idle" });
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
              onClick={handlePaste}
              className="h-10 rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95"
            >
              <ClipboardPaste className="w-4 h-4 text-[var(--fx-accent)]" />
              <span>붙여넣기</span>
            </button>
            <button
              type="button"
              disabled={!openaiKey.trim() || verify.status === "checking"}
              onClick={handleVerify}
              className="h-10 rounded-[14px] bg-[var(--fx-tint)] text-[var(--fx-accent)] text-xs font-extrabold flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-45"
            >
              {verify.status === "checking" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>연결 테스트</span>
            </button>
          </div>

          {verify.status === "ok" && (
            <p className="text-xs font-bold text-[var(--state-live)] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{verify.message}</span>
            </p>
          )}
          {verify.status === "error" && (
            <p className="text-xs font-bold text-[var(--state-danger)] flex items-center gap-1.5">
              <XCircle className="w-4 h-4 shrink-0" />
              <span>{verify.message}</span>
            </p>
          )}
        </section>

        {/* Privacy Notice */}
        <div className="flex items-start gap-2 text-xs text-[var(--text-secondary)] px-1 mt-3.5">
          <ShieldCheck className="w-4 h-4 text-[var(--state-live)] shrink-0 mt-0.5" />
          <span>
            입력한 OpenAI 키는 <strong>이 기기 브라우저에만 저장</strong>되며, 외부 DB에 저장되지
            않습니다.
          </span>
        </div>

        {/* Actions */}
        <div className="space-y-2 pt-4">
          <button
            type="button"
            disabled={!openaiKey.trim()}
            onClick={handleSave}
            className="w-full h-14 rounded-[20px] text-white font-extrabold text-base shadow-lg active:scale-[0.98] transition-transform disabled:opacity-45"
            style={{
              background: "linear-gradient(135deg, var(--fx-accent), var(--fx-accent-deep))",
            }}
          >
            저장하고 ChatGPT로 전환하기
          </button>

          {initialOpenAIKey && (
            <button
              type="button"
              onClick={handleRemove}
              className="w-full h-11 rounded-[16px] text-xs font-extrabold text-[var(--state-danger)] bg-[var(--state-danger-tint)] flex items-center justify-center gap-1.5 active:scale-95"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>OpenAI 키 삭제하고 Gemini로 돌아가기</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
