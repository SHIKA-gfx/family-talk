"use client";

import { Volume2, X } from "lucide-react";
import type { TranscriptItem } from "@/lib/providers/types";

interface FullscreenModalProps {
  item: TranscriptItem | null;
  slowHintId: string | null;
  onReplay: (item: TranscriptItem) => void;
  onClose: () => void;
}

export function FullscreenModal({ item, slowHintId, onReplay, onClose }: FullscreenModalProps) {
  if (!item) return null;
  const isSlowNext = slowHintId === item.id;

  return (
    <div
      className="fixed inset-0 z-50 bg-white text-slate-950 flex flex-col justify-between p-6 safe-top safe-bottom"
      role="dialog"
      aria-modal="true"
      aria-label="번역문 크게 보기"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
            직원·기사님께 보여주기
          </span>
          {item.sourceText && (
            <p className="text-base sm:text-lg font-bold text-slate-500 mt-2 vi-safe">
              {item.sourceText}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center shrink-0 active:scale-90"
          aria-label="닫기"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="my-auto py-6 flex flex-col items-center justify-center text-center overflow-y-auto gap-4">
        <p className="vi-safe font-black text-[clamp(36px,9.2vw,60px)] leading-snug text-slate-950 tracking-tight">
          {item.translatedText}
        </p>
        {item.pronunciation && (
          <p className="text-lg sm:text-xl font-bold text-blue-700 bg-blue-50 px-4 py-1.5 rounded-full">
            발음: {item.pronunciation}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 max-w-lg w-full mx-auto">
        <button
          type="button"
          onClick={() => onReplay(item)}
          className="h-16 rounded-[20px] bg-blue-700 text-white font-extrabold text-lg flex items-center justify-center gap-2 shadow-lg active:scale-95"
        >
          <Volume2 className="w-6 h-6" />
          <span>{isSlowNext ? "🐢 느리게 읽기" : "크게 읽어주기"}</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-16 rounded-[20px] bg-slate-200 text-slate-900 font-extrabold text-lg flex items-center justify-center gap-2 active:scale-95"
        >
          <X className="w-6 h-6" />
          <span>닫기</span>
        </button>
      </div>
    </div>
  );
}
