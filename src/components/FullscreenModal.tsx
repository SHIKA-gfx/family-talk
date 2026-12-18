"use client";

import { Volume2, X } from "lucide-react";
import type { TranscriptItem } from "@/lib/providers/types";

interface FullscreenModalProps {
  item: TranscriptItem | null;
  onReplay: (item: TranscriptItem) => void;
  onClose: () => void;
}

export function FullscreenModal({ item, onReplay, onClose }: FullscreenModalProps) {
  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-white text-gray-950 flex flex-col justify-between p-6 safe-top safe-bottom"
      role="dialog"
      aria-modal="true"
      aria-label="번역문 크게 보기"
    >
      <div className="flex items-center justify-between">
        <span className="text-base font-bold text-gray-500">
          {item.sourceText ? `"${item.sourceText}"` : "크게 보기"}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center active:scale-95"
          aria-label="닫기"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="my-auto py-6 flex items-center justify-center text-center overflow-y-auto">
        <p className="vi-safe font-extrabold text-[clamp(36px,9vw,58px)] leading-snug text-gray-950">
          {item.translatedText}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 max-w-lg w-full mx-auto">
        <button
          type="button"
          onClick={() => onReplay(item)}
          className="h-16 rounded-2xl bg-blue-700 text-white font-extrabold text-lg flex items-center justify-center gap-2 active:scale-95"
        >
          <Volume2 className="w-6 h-6" />
          <span>크게 읽어주기</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-16 rounded-2xl bg-gray-200 text-gray-900 font-extrabold text-lg flex items-center justify-center gap-2 active:scale-95"
        >
          <X className="w-6 h-6" />
          <span>닫기</span>
        </button>
      </div>
    </div>
  );
}
