"use client";

import { useMemo, useState } from "react";
import {
  Calculator,
  Maximize2,
  MessageSquareText,
  Minus,
  Plus,
  Search,
  Sparkles,
  Star,
  Volume2,
  WifiOff,
  X,
} from "lucide-react";
import {
  NHATRANG_PHRASES,
  PHRASE_CATEGORIES,
  type PhraseCategory,
} from "@/data/nhatrang-phrases";
import {
  COMPOSER_ITEMS,
  COMPOSER_MODIFIERS,
  composeBargainSentences,
  composeOrderSentence,
  formatVnd,
  formatVndKoreanUnit,
  vndToKrw,
} from "@/lib/offline/composer";
import type { ForeignLanguage } from "@/lib/prompts";
import type { TranscriptItem } from "@/lib/providers/types";

interface OfflineViewProps {
  foreignLang: ForeignLanguage;
  isOffline: boolean;
  largeText: boolean;
  krwPer10kVnd: number;
  favorites: TranscriptItem[];
  history: TranscriptItem[];
  replayingId: string | null;
  slowHintId: string | null;
  onSpeakText: (params: {
    id: string;
    text: string;
    lang: "ko" | "vi" | "en";
  }) => void;
  onExpand: (item: TranscriptItem) => void;
  onToggleFavorite: (item: TranscriptItem) => void;
  isFavorite: (translatedText: string) => boolean;
}

type OfflineSubTab = "phrases" | "composer" | "currency";

const QUICK_VND_AMOUNTS = [20000, 50000, 100000, 200000, 300000, 500000];

export function OfflineView({
  foreignLang,
  isOffline,
  largeText,
  krwPer10kVnd,
  favorites,
  history,
  replayingId,
  slowHintId,
  onSpeakText,
  onExpand,
  onToggleFavorite,
  isFavorite,
}: OfflineViewProps) {
  const [subTab, setSubTab] = useState<OfflineSubTab>("phrases");
  const [category, setCategory] = useState<PhraseCategory | "favorites">("food");
  const [query, setQuery] = useState("");

  // Smart Slot Composer State
  const [selectedItemId, setSelectedItemId] = useState(COMPOSER_ITEMS[0].id);
  const [quantity, setQuantity] = useState(2);
  const [selectedModifiers, setSelectedModifiers] = useState<string[]>(["no-cilantro"]);

  // VND Converter & Bargain State
  const [vndInput, setVndInput] = useState("100000");

  const composedOrder = useMemo(
    () => composeOrderSentence(selectedItemId, quantity, selectedModifiers),
    [selectedItemId, quantity, selectedModifiers]
  );

  const vndNumber = Math.max(0, Number(vndInput.replace(/[^0-9]/g, "")) || 0);
  const krwApprox = vndToKrw(vndNumber, krwPer10kVnd);
  const bargain = useMemo(() => composeBargainSentences(vndNumber || 100000), [vndNumber]);

  const toggleModifier = (id: string) => {
    setSelectedModifiers((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  };

  // Unified fuzzy search across pre-cached phrases, favorites, and past online history
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;

    const fromPhrases = NHATRANG_PHRASES.filter(
      (p) =>
        p.ko.toLowerCase().includes(q) ||
        p.vi.toLowerCase().includes(q) ||
        p.en.toLowerCase().includes(q) ||
        p.keywords.some((k) => k.toLowerCase().includes(q))
    ).map((p) => ({
      id: p.id,
      ko: p.ko,
      translated: foreignLang === "vi" ? p.vi : p.en,
      pronunciation: foreignLang === "vi" ? p.viPronunciation : undefined,
      targetLang: foreignLang,
      badge: "오프라인 사전",
    }));

    const seen = new Set(fromPhrases.map((x) => x.translated));
    const fromSaved = [...favorites, ...history]
      .filter(
        (h) =>
          h.sourceText.toLowerCase().includes(q) ||
          h.translatedText.toLowerCase().includes(q)
      )
      .filter((h) => {
        if (seen.has(h.translatedText)) return false;
        seen.add(h.translatedText);
        return true;
      })
      .map((h) => ({
        id: h.id,
        ko: h.speaker === "ko" ? h.sourceText : h.translatedText,
        translated: h.speaker === "ko" ? h.translatedText : h.sourceText,
        pronunciation: undefined as string | undefined,
        targetLang: (h.speaker === "ko" ? h.targetLang : h.sourceLang) as "ko" | "vi" | "en",
        badge: "내 저장 기록",
      }));

    return [...fromPhrases, ...fromSaved];
  }, [query, foreignLang, favorites, history]);

  const filteredPhrases = useMemo(() => {
    if (category === "favorites") return [];
    return NHATRANG_PHRASES.filter((p) => p.category === category);
  }, [category]);

  const makeExpandItem = (params: {
    id: string;
    ko: string;
    translated: string;
    pronunciation?: string;
    targetLang: "ko" | "vi" | "en";
  }): TranscriptItem => ({
    id: params.id,
    speaker: "ko",
    sourceLang: "ko",
    targetLang: params.targetLang,
    sourceText: params.ko,
    translatedText: params.translated,
    pronunciation: params.pronunciation,
    timestamp: Date.now(),
    provider: "offline",
  });

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-3.5 pb-6">
      {/* Offline Status Pill */}
      <div
        className="px-4 py-3 rounded-[20px] border flex items-center justify-between gap-2"
        style={{
          backgroundColor: isOffline ? "var(--fx-tint)" : "var(--state-live-tint)",
          borderColor: isOffline ? "var(--fx-border)" : "var(--state-live)",
        }}
      >
        <div className="flex items-center gap-2.5 text-sm font-bold">
          <WifiOff
            className="w-4.5 h-4.5 shrink-0"
            style={{ color: isOffline ? "var(--fx-accent)" : "var(--state-live)" }}
          />
          <span>
            {isOffline
              ? "인터넷이 끊겼어요 · 오프라인 번역기가 즉시 작동 중입니다"
              : "비행기·바다·지하에서도 인터넷 없이 0초 작동해요"}
          </span>
        </div>
      </div>

      {/* Unified Instant Search */}
      <div className="relative">
        <Search className="w-5 h-5 text-[var(--text-secondary)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="단어 검색 (예: 고수, 얼마, 화장실, 공항, 마사지)"
          className="w-full h-13 pl-11 pr-11 rounded-[20px] ceramic-card border border-[var(--border-subtle)] text-base font-medium placeholder:text-[var(--text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--ko-accent)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="검색어 지우기"
            className="w-8 h-8 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* If Searching, Show Instant Unified Results */}
      {searchResults ? (
        <div className="space-y-3">
          <p className="text-sm font-bold text-[var(--text-secondary)] px-1">
            검색 결과 {searchResults.length}건 (사전 + 내 과거 번역)
          </p>
          {searchResults.length === 0 ? (
            <div className="p-6 rounded-[24px] ceramic-card border border-[var(--border-subtle)] text-center space-y-2">
              <p className="text-base font-bold">일치하는 오프라인 문장이 없어요.</p>
              <p className="text-sm text-[var(--text-secondary)]">
                아래 <strong>문장 조립</strong>이나 <strong>동(₫) 환산</strong>을 써보시거나, 긴 자유 문장은 iPhone 기본{" "}
                <strong>&apos;번역&apos; 앱</strong>을 활용해 주세요.
              </p>
            </div>
          ) : (
            searchResults.map((res) => {
              const item = makeExpandItem(res);
              const fav = isFavorite(res.translated);
              const isSlowNext = slowHintId === res.id;
              return (
                <div
                  key={res.id}
                  className="p-4 rounded-[24px] ceramic-card border border-[var(--border-subtle)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                        {res.badge}
                      </span>
                      <p className="text-base font-semibold text-[var(--text-secondary)] mt-1.5">
                        {res.ko}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(item)}
                      aria-label="즐겨찾기"
                      className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center shrink-0"
                    >
                      <Star
                        className="w-5 h-5"
                        style={{
                          color: fav ? "var(--state-gold)" : "var(--text-secondary)",
                          fill: fav ? "var(--state-gold)" : "none",
                        }}
                      />
                    </button>
                  </div>
                  <p
                    className={`vi-safe font-extrabold text-[var(--text-primary)] ${
                      largeText ? "text-[28px]" : "text-[23px]"
                    }`}
                  >
                    {res.translated}
                  </p>
                  {res.pronunciation && (
                    <p className="text-sm font-bold text-[var(--ko-accent)]">
                      발음: {res.pronunciation}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onSpeakText({ id: res.id, text: res.translated, lang: res.targetLang })
                      }
                      className="h-11 rounded-[16px] bg-[var(--ko-tint)] text-[var(--ko-accent)] font-bold text-sm flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>
                        {replayingId === res.id
                          ? "읽는 중..."
                          : isSlowNext
                          ? "🐢 느리게 듣기"
                          : "음성 듣기"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onExpand(item)}
                      className="h-11 rounded-[16px] bg-[var(--bg-subtle)] font-bold text-sm flex items-center justify-center gap-1.5 active:scale-95"
                    >
                      <Maximize2 className="w-4 h-4" />
                      <span>크게 보기</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <>
          {/* 3 Sub-Tabs for Offline Suite */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-[20px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setSubTab("phrases")}
              className={`h-11 rounded-[15px] text-sm font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                subTab === "phrases"
                  ? "bg-[var(--bg-surface)] text-[var(--ko-accent)] shadow-sm"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <MessageSquareText className="w-4 h-4" />
              <span>필수 회화</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab("composer")}
              className={`h-11 rounded-[15px] text-sm font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                subTab === "composer"
                  ? "bg-[var(--bg-surface)] text-[var(--ko-accent)] shadow-sm"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>문장 조립</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab("currency")}
              className={`h-11 rounded-[15px] text-sm font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                subTab === "currency"
                  ? "bg-[var(--bg-surface)] text-[var(--fx-accent)] shadow-sm"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Calculator className="w-4 h-4" />
              <span>동(₫) 환산</span>
            </button>
          </div>

          {/* SUBTAB 1: Phrasebook + Favorites */}
          {subTab === "phrases" && (
            <div className="space-y-3">
              {/* Category Horizontal Chips */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                <button
                  type="button"
                  onClick={() => setCategory("favorites")}
                  className={`px-3.5 h-10 rounded-full text-sm font-bold shrink-0 flex items-center gap-1.5 border transition-all ${
                    category === "favorites"
                      ? "bg-[var(--state-gold)] text-white border-transparent shadow-sm"
                      : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)]"
                  }`}
                >
                  <Star className="w-3.5 h-3.5 fill-current" />
                  <span>즐겨찾기 ({favorites.length})</span>
                </button>
                {PHRASE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`px-3.5 h-10 rounded-full text-sm font-bold shrink-0 flex items-center gap-1.5 border transition-all ${
                      category === cat.id
                        ? "bg-[var(--ko-accent)] text-white border-transparent shadow-sm"
                        : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)]"
                    }`}
                  >
                    <span>{cat.emoji}</span>
                    <span>{cat.label}</span>
                  </button>
                ))}
              </div>

              {category === "favorites" ? (
                favorites.length === 0 ? (
                  <div className="p-7 rounded-[24px] ceramic-card border border-[var(--border-subtle)] text-center space-y-2">
                    <Star className="w-8 h-8 mx-auto text-[var(--state-gold)]" />
                    <p className="text-base font-bold">저장된 즐겨찾기가 아직 없어요</p>
                    <p className="text-sm text-[var(--text-secondary)]">
                      번역 카드나 회화에서 <strong>★ 별표</strong>를 누르면 여기에 모여 오프라인에서도 바로 꺼내 쓸 수 있어요.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {favorites.map((favItem) => (
                      <div
                        key={favItem.id}
                        className="p-4 rounded-[24px] ceramic-card border border-[var(--border-subtle)] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-base font-semibold text-[var(--text-secondary)]">
                            {favItem.sourceText}
                          </p>
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(favItem)}
                            aria-label="즐겨찾기 해제"
                            className="w-9 h-9 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center shrink-0"
                          >
                            <Star
                              className="w-4.5 h-4.5"
                              style={{ color: "var(--state-gold)", fill: "var(--state-gold)" }}
                            />
                          </button>
                        </div>
                        <p
                          className={`vi-safe font-extrabold ${
                            largeText ? "text-[28px]" : "text-[22px]"
                          }`}
                        >
                          {favItem.translatedText}
                        </p>
                        {favItem.pronunciation && (
                          <p className="text-sm font-bold text-[var(--ko-accent)]">
                            발음: {favItem.pronunciation}
                          </p>
                        )}
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              onSpeakText({
                                id: favItem.id,
                                text: favItem.translatedText,
                                lang: favItem.targetLang,
                              })
                            }
                            className="h-11 rounded-[16px] bg-[var(--ko-tint)] text-[var(--ko-accent)] font-bold text-sm flex items-center justify-center gap-1.5"
                          >
                            <Volume2 className="w-4 h-4" />
                            <span>{slowHintId === favItem.id ? "🐢 느리게 듣기" : "음성 듣기"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onExpand(favItem)}
                            className="h-11 rounded-[16px] bg-[var(--bg-subtle)] font-bold text-sm flex items-center justify-center gap-1.5"
                          >
                            <Maximize2 className="w-4 h-4" />
                            <span>크게 보기</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-2.5">
                  {filteredPhrases.map((p) => {
                    const translated = foreignLang === "vi" ? p.vi : p.en;
                    const pron = foreignLang === "vi" ? p.viPronunciation : undefined;
                    const cardItem = makeExpandItem({
                      id: p.id,
                      ko: p.ko,
                      translated,
                      pronunciation: pron,
                      targetLang: foreignLang,
                    });
                    const fav = isFavorite(translated);
                    const isSlowNext = slowHintId === p.id;

                    return (
                      <article
                        key={p.id}
                        className="p-4 rounded-[24px] ceramic-card border border-[var(--border-subtle)] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-base font-bold text-[var(--text-secondary)]">{p.ko}</p>
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(cardItem)}
                            aria-label="즐겨찾기"
                            className="w-9 h-9 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center shrink-0 active:scale-90"
                          >
                            <Star
                              className="w-4.5 h-4.5"
                              style={{
                                color: fav ? "var(--state-gold)" : "var(--text-secondary)",
                                fill: fav ? "var(--state-gold)" : "none",
                              }}
                            />
                          </button>
                        </div>

                        <p
                          className={`vi-safe font-extrabold text-[var(--text-primary)] ${
                            largeText ? "text-[28px]" : "text-[22px]"
                          }`}
                        >
                          {translated}
                        </p>

                        {pron && (
                          <p className="text-sm font-bold text-[var(--ko-accent)]">
                            발음: {pron}
                          </p>
                        )}

                        <div className="grid grid-cols-2 gap-2 pt-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onSpeakText({ id: p.id, text: translated, lang: foreignLang })
                            }
                            className="h-11 rounded-[16px] bg-[var(--ko-tint)] text-[var(--ko-accent)] font-bold text-sm flex items-center justify-center gap-1.5 active:scale-95"
                          >
                            <Volume2 className="w-4 h-4" />
                            <span>
                              {replayingId === p.id
                                ? "읽는 중..."
                                : isSlowNext
                                ? "🐢 느리게 듣기"
                                : "음성 듣기"}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onExpand(cardItem)}
                            className="h-11 rounded-[16px] bg-[var(--bg-subtle)] font-bold text-sm flex items-center justify-center gap-1.5 active:scale-95"
                          >
                            <Maximize2 className="w-4 h-4" />
                            <span>크게 보기</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUBTAB 2: Smart Offline Order Composer */}
          {subTab === "composer" && (
            <div className="space-y-4">
              {/* Live Composed Output Hero */}
              <div className="p-5 rounded-[28px] border-2 border-[var(--ko-border)] bg-[var(--ko-tint)] space-y-2.5 shadow-sm">
                <span className="text-xs font-extrabold px-2.5 py-1 rounded-full bg-[var(--bg-surface)] text-[var(--ko-accent)]">
                  오프라인 즉석 주문 조립
                </span>
                <p className="text-base font-bold text-[var(--text-secondary)]">
                  {composedOrder.ko}
                </p>
                <p
                  className={`vi-safe font-extrabold text-[var(--text-primary)] ${
                    largeText ? "text-[30px]" : "text-[25px]"
                  }`}
                >
                  {foreignLang === "vi" ? composedOrder.vi : composedOrder.en}
                </p>
                {foreignLang === "vi" && (
                  <p className="text-sm font-bold text-[var(--ko-accent)]">
                    발음: {composedOrder.viPronunciation}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSpeakText({
                        id: "composer-live",
                        text: foreignLang === "vi" ? composedOrder.vi : composedOrder.en,
                        lang: foreignLang,
                      })
                    }
                    className="h-12 rounded-[18px] bg-[var(--ko-accent)] text-white font-extrabold text-base flex items-center justify-center gap-1.5 active:scale-95"
                  >
                    <Volume2 className="w-5 h-5" />
                    <span>{slowHintId === "composer-live" ? "🐢 느리게" : "음성 듣기"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onExpand(
                        makeExpandItem({
                          id: "composer-live",
                          ko: composedOrder.ko,
                          translated:
                            foreignLang === "vi" ? composedOrder.vi : composedOrder.en,
                          pronunciation:
                            foreignLang === "vi" ? composedOrder.viPronunciation : undefined,
                          targetLang: foreignLang,
                        })
                      )
                    }
                    className="h-12 rounded-[18px] bg-[var(--bg-surface)] border border-[var(--ko-border)] font-extrabold text-base flex items-center justify-center gap-1.5 active:scale-95"
                  >
                    <Maximize2 className="w-5 h-5 text-[var(--fx-accent)]" />
                    <span>직원 보여주기</span>
                  </button>
                </div>
              </div>

              {/* Step 1: Pick Menu Item */}
              <div className="p-4 rounded-[24px] ceramic-card border border-[var(--border-subtle)] space-y-3">
                <p className="text-sm font-extrabold text-[var(--text-secondary)]">1. 메뉴 선택</p>
                <div className="flex flex-wrap gap-2">
                  {COMPOSER_ITEMS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedItemId(item.id)}
                      className={`px-3.5 py-2 rounded-[14px] text-sm font-bold border transition-all ${
                        selectedItemId === item.id
                          ? "bg-[var(--ko-accent)] text-white border-transparent shadow-sm"
                          : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                      }`}
                    >
                      {item.ko}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Quantity */}
              <div className="p-4 rounded-[24px] ceramic-card border border-[var(--border-subtle)] flex items-center justify-between">
                <p className="text-sm font-extrabold text-[var(--text-secondary)]">2. 수량 선택</p>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-11 h-11 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center active:scale-90"
                    aria-label="수량 줄이기"
                  >
                    <Minus className="w-5 h-5" />
                  </button>
                  <span className="text-2xl font-extrabold tabular-nums w-8 text-center">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(6, q + 1))}
                    className="w-11 h-11 rounded-full bg-[var(--ko-accent)] text-white flex items-center justify-center active:scale-90"
                    aria-label="수량 늘리기"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Step 3: Custom Options */}
              <div className="p-4 rounded-[24px] ceramic-card border border-[var(--border-subtle)] space-y-3">
                <p className="text-sm font-extrabold text-[var(--text-secondary)]">
                  3. 요청 사항 (여러 개 선택 가능)
                </p>
                <div className="flex flex-wrap gap-2">
                  {COMPOSER_MODIFIERS.map((mod) => {
                    const active = selectedModifiers.includes(mod.id);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => toggleModifier(mod.id)}
                        className={`px-3.5 py-2 rounded-[14px] text-sm font-bold border transition-all ${
                          active
                            ? "bg-[var(--fx-accent)] text-white border-transparent shadow-sm"
                            : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                        }`}
                      >
                        {active ? "✓ " : ""}
                        {mod.ko}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SUBTAB 3: VND <-> KRW Converter & Bargain Cards */}
          {subTab === "currency" && (
            <div className="space-y-4">
              <div className="p-5 rounded-[28px] ceramic-card border border-[var(--border-subtle)] space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-[var(--text-secondary)]">
                    베트남 동(VND) 입력
                  </span>
                  <span className="text-xs font-bold text-[var(--text-secondary)] tabular-nums">
                    기준: 10,000₫ ≈ {krwPer10kVnd}원
                  </span>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    value={vndNumber ? vndNumber.toLocaleString("ko-KR") : ""}
                    onChange={(e) => setVndInput(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder="100,000"
                    className="w-full h-16 px-4 pr-12 rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-3xl font-extrabold tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--fx-accent)]"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-2xl font-extrabold text-[var(--fx-accent)]">
                    ₫
                  </span>
                </div>

                {/* Quick Amount Chips */}
                <div className="flex flex-wrap gap-2">
                  {QUICK_VND_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setVndInput(String(amt))}
                      className={`px-3 py-1.5 rounded-full text-sm font-bold tabular-nums border ${
                        vndNumber === amt
                          ? "bg-[var(--fx-accent)] text-white border-transparent"
                          : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                      }`}
                    >
                      {formatVndKoreanUnit(amt)}
                    </button>
                  ))}
                </div>

                {/* Big Korean Won Readout */}
                <div className="p-4 rounded-[20px] bg-[var(--fx-tint)] border border-[var(--fx-border)] flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[var(--fx-accent)]">한국 돈으로 약</p>
                    <p className="text-xs font-semibold text-[var(--text-secondary)] mt-0.5 tabular-nums">
                      {formatVnd(vndNumber)} ({formatVndKoreanUnit(vndNumber)})
                    </p>
                  </div>
                  <p className="text-3xl sm:text-4xl font-black text-[var(--fx-accent)] tabular-nums">
                    {krwApprox.toLocaleString("ko-KR")}원
                  </p>
                </div>
              </div>

              {/* Instant Offline Bargain Sentence Cards */}
              {[
                { key: "bargain-ask", label: "흥정할 때", data: bargain.askPrice },
                { key: "bargain-pay", label: "계산할 때", data: bargain.payNow },
              ].map(({ key, label, data }) => {
                const translated = foreignLang === "vi" ? data.vi : data.en;
                const pron = foreignLang === "vi" ? data.viPronunciation : undefined;
                return (
                  <div
                    key={key}
                    className="p-4 rounded-[24px] ceramic-card border border-[var(--border-subtle)] space-y-2"
                  >
                    <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[var(--fx-tint)] text-[var(--fx-accent)]">
                      {label}
                    </span>
                    <p className="text-sm font-bold text-[var(--text-secondary)]">{data.ko}</p>
                    <p className="vi-safe text-xl sm:text-2xl font-extrabold">{translated}</p>
                    {pron && (
                      <p className="text-sm font-bold text-[var(--ko-accent)]">발음: {pron}</p>
                    )}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSpeakText({ id: key, text: translated, lang: foreignLang })
                        }
                        className="h-11 rounded-[16px] bg-[var(--ko-tint)] text-[var(--ko-accent)] font-bold text-sm flex items-center justify-center gap-1.5"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>음성 듣기</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onExpand(
                            makeExpandItem({
                              id: key,
                              ko: data.ko,
                              translated,
                              pronunciation: pron,
                              targetLang: foreignLang,
                            })
                          )
                        }
                        className="h-11 rounded-[16px] bg-[var(--bg-subtle)] font-bold text-sm flex items-center justify-center gap-1.5"
                      >
                        <Maximize2 className="w-4 h-4" />
                        <span>크게 보기</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
