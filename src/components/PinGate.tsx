"use client";

import { useState } from "react";
import { Delete, Globe2, Lock } from "lucide-react";

interface PinGateProps {
  onSuccess: (availableProviders: { gemini: boolean; openai: boolean }) => void;
}

export function PinGate({ onSuccess }: PinGateProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submitPin = async (candidate: string) => {
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: candidate }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        availableProviders?: { gemini: boolean; openai: boolean };
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "비밀번호가 맞지 않아요.");
        setPin("");
        return;
      }
      onSuccess(data.availableProviders || { gemini: true, openai: true });
    } catch {
      setError("네트워크 연결을 확인해 주세요.");
      setPin("");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (submitting || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError("");
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (submitting) return;
    setPin((prev) => prev.slice(0, -1));
    setError("");
  };

  const digits = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

  return (
    <main className="min-h-dvh coastal-mesh flex flex-col items-center justify-between px-6 py-10 safe-top safe-bottom text-[var(--text-primary)]">
      <div className="w-full max-w-sm flex flex-col items-center text-center pt-6">
        <div
          className="w-20 h-20 rounded-[26px] text-white flex items-center justify-center shadow-xl mb-5"
          style={{
            background: "linear-gradient(135deg, var(--ko-accent), #0ea5e9)",
          }}
        >
          <Globe2 className="w-10 h-10" />
        </div>
        <h1 className="text-3xl font-black tracking-tight">Family Talk</h1>
        <p className="text-base text-[var(--text-secondary)] mt-1.5 font-semibold">
          나트랑 가족여행 실시간 통역기
        </p>

        <div className="mt-8 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-extrabold shadow-xs">
          <Lock className="w-4 h-4 text-[var(--ko-accent)]" />
          <span>가족 비밀번호 4자리</span>
        </div>

        <div className="mt-5 flex items-center gap-4" aria-label="입력된 비밀번호 자리수">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pin.length;
            return (
              <div
                key={idx}
                className={`w-14 h-14 rounded-[20px] border-2 flex items-center justify-center transition-all ${
                  filled
                    ? "border-[var(--ko-accent)] bg-[var(--ko-tint)] shadow-sm"
                    : "border-[var(--border-subtle)] ceramic-card"
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full transition-transform ${
                    filled ? "bg-[var(--ko-accent)] scale-100" : "bg-transparent scale-0"
                  }`}
                />
              </div>
            );
          })}
        </div>

        <p className="min-h-7 mt-4 text-base font-bold text-[var(--state-danger)]">
          {submitting ? "확인하는 중..." : error}
        </p>
      </div>

      <div className="w-full max-w-xs grid grid-cols-3 gap-3 pb-4">
        {digits.map((d) => (
          <button
            key={d}
            type="button"
            disabled={submitting}
            onClick={() => handleDigit(d)}
            className="h-16 rounded-[20px] ceramic-card border border-[var(--border-subtle)] text-2xl font-extrabold active:scale-95 active:bg-[var(--ko-tint)] transition-transform"
          >
            {d}
          </button>
        ))}
        <div />
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleDigit("0")}
          className="h-16 rounded-[20px] ceramic-card border border-[var(--border-subtle)] text-2xl font-extrabold active:scale-95 active:bg-[var(--ko-tint)] transition-transform"
        >
          0
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={handleBackspace}
          aria-label="지우기"
          className="h-16 rounded-[20px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex items-center justify-center active:scale-95 transition-transform"
        >
          <Delete className="w-7 h-7" />
        </button>
      </div>
    </main>
  );
}
