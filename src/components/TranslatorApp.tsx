"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Hand,
  Loader2,
  Mic,
  Radio,
  RefreshCw,
  Square,
  Trash2,
  Volume2,
  Wifi,
} from "lucide-react";
import {
  playFeedbackTone,
  speakWithWebSpeechFallback,
  unlockAudioContext,
} from "@/lib/audio/feedback";
import { acquireMicStream, stopMediaStream } from "@/lib/audio/mic-capture";
import { GeminiLiveAdapter } from "@/lib/providers/gemini-adapter";
import { HttpTurnRecorder } from "@/lib/providers/http-turn";
import { OpenAIRealtimeAdapter } from "@/lib/providers/openai-adapter";
import type {
  EngineProvider,
  OpenAIQuality,
  RealtimeTranslatorAdapter,
  SessionMode,
  TranscriptItem,
  TranslatorState,
  TurnDirection,
} from "@/lib/providers/types";
import type { ForeignLanguage, SpeechRate } from "@/lib/prompts";
import { AudioWaveform } from "./AudioWaveform";
import { FaceToFaceView } from "./FaceToFaceView";
import { FullscreenModal } from "./FullscreenModal";
import { HeroCard } from "./HeroCard";
import { PinGate } from "./PinGate";
import { SettingsSheet } from "./SettingsSheet";
import { TopBar } from "./TopBar";

const HISTORY_STORAGE_KEY = "family_talk_history_v1";
const MAX_SESSION_SECONDS = 300; // 5-minute safety guardrail

interface TranslatorAppProps {
  initialAuthenticated: boolean;
  initialAvailableProviders: { gemini: boolean; openai: boolean };
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function TranslatorApp({
  initialAuthenticated,
  initialAvailableProviders,
}: TranslatorAppProps) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [availableProviders, setAvailableProviders] = useState(initialAvailableProviders);

  // Pick an available provider by default (prefer Gemini if both available)
  const [provider, setProvider] = useState<EngineProvider>(() =>
    initialAvailableProviders.gemini || !initialAvailableProviders.openai ? "gemini" : "openai"
  );
  const [mode, setMode] = useState<SessionMode>("realtime");
  const [foreignLang, setForeignLang] = useState<ForeignLanguage>("vi");
  const [speechRate, setSpeechRate] = useState<SpeechRate>("normal");
  const [openaiQuality, setOpenAIQuality] = useState<OpenAIQuality>("mini");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [useHttpTurnFallback, setUseHttpTurnFallback] = useState(false);

  const [state, setState] = useState<TranslatorState>("idle");
  const [activePttDirection, setActivePttDirection] = useState<TurnDirection | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [remainingSec, setRemainingSec] = useState(MAX_SESSION_SECONDS);

  const [history, setHistory] = useState<TranscriptItem[]>([]);
  const [liveItem, setLiveItem] = useState<TranscriptItem | null>(null);
  const [replayingId, setReplayingId] = useState<string | null>(null);

  const [faceToFaceOpen, setFaceToFaceOpen] = useState(false);
  const [fullscreenItem, setFullscreenItem] = useState<TranscriptItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const adapterRef = useRef<RealtimeTranslatorAdapter | null>(null);
  const httpRecorderRef = useRef<HttpTurnRecorder | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const replayAudioRef = useRef<HTMLAudioElement | null>(null);
  const scrollAnchorRef = useRef<HTMLDivElement | null>(null);

  const isSessionActive = state !== "idle" && state !== "error";

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  // Register lightweight PWA Service Worker
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Apply light/dark theme attribute on root element
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Restore recent conversation history from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as TranscriptItem[];
        if (Array.isArray(parsed)) setHistory(parsed.slice(-20));
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  // Persist history (without large audio blobs)
  useEffect(() => {
    try {
      const compact = history.slice(-20).map((item) => ({
        ...item,
        audioBase64: undefined,
      }));
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore quota error
    }
  }, [history]);

  // Auto-scroll when new transcript appears
  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [history.length, liveItem?.translatedText]);

  const releaseWakeLock = useCallback(async () => {
    try {
      await wakeLockRef.current?.release();
    } catch {}
    wakeLockRef.current = null;
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      if ("wakeLock" in navigator && !wakeLockRef.current) {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
      }
    } catch {
      // Optional enhancement
    }
  }, []);

  const stopAllSessions = useCallback(
    async (silent = false) => {
      if (adapterRef.current) {
        const adapter = adapterRef.current;
        adapterRef.current = null;
        await adapter.disconnect();
      }
      if (httpRecorderRef.current) {
        httpRecorderRef.current.cancel();
        httpRecorderRef.current = null;
      }
      setActivePttDirection(null);
      setAudioLevel(0);
      setState("idle");
      setRemainingSec(MAX_SESSION_SECONDS);
      await releaseWakeLock();
      if (!silent) playFeedbackTone("stop");
    },
    [releaseWakeLock]
  );

  // Stop active session cleanly when app moves to background (prevents ghost billing on iOS)
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && adapterRef.current) {
        void stopAllSessions(true);
        showToast("화면을 벗어나 통역을 안전하게 멈췄어요.");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [stopAllSessions, showToast]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      void stopAllSessions(true);
    };
  }, [stopAllSessions]);

  // 5-minute safety session countdown
  useEffect(() => {
    if (!isSessionActive || mode !== "realtime") return;
    const id = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          void stopAllSessions(false);
          showToast("안전 자동 종료(5분)로 통역을 마쳤어요.");
          return MAX_SESSION_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [isSessionActive, mode, stopAllSessions, showToast]);

  const handleTranscriptUpdate = useCallback((item: TranscriptItem, isFinal: boolean) => {
    if (isFinal) {
      setLiveItem(null);
      setHistory((prev) => {
        const existingIdx = prev.findIndex((p) => p.id === item.id);
        if (existingIdx !== -1) {
          const copy = [...prev];
          copy[existingIdx] = item;
          return copy;
        }
        return [...prev.slice(-19), item];
      });
    } else {
      setLiveItem(item);
    }
  }, []);

  const connectRealtimeAdapter = useCallback(
    async (
      targetProvider: EngineProvider,
      targetMode: SessionMode,
      stream: MediaStream,
      directionHint?: TurnDirection
    ): Promise<RealtimeTranslatorAdapter> => {
      const adapter: RealtimeTranslatorAdapter =
        targetProvider === "gemini" ? new GeminiLiveAdapter() : new OpenAIRealtimeAdapter();
      adapterRef.current = adapter;
      setErrorBanner(null);

      await adapter.connect(
        stream,
        {
          mode: targetMode,
          foreignLang,
          speechRate,
          openaiQuality,
          directionHint,
        },
        {
          onTranscriptUpdate: handleTranscriptUpdate,
          onStateChange: (nextState) => setState(nextState),
          onAudioLevel: (lvl) => setAudioLevel(lvl),
          onError: (msg) => {
            playFeedbackTone("error");
            setErrorBanner(msg);
            setState("error");
          },
        }
      );

      setRemainingSec(MAX_SESSION_SECONDS);
      await requestWakeLock();
      return adapter;
    },
    [foreignLang, speechRate, openaiQuality, handleTranscriptUpdate, requestWakeLock]
  );

  // Primary Realtime Start / Stop
  const handleToggleRealtime = async () => {
    // 1. Always unlock AudioContext synchronously inside click gesture (iOS Safari rule)
    unlockAudioContext();
    setErrorBanner(null);

    if (isSessionActive) {
      await stopAllSessions(false);
      return;
    }

    if (!availableProviders[provider]) {
      setErrorBanner(
        `${provider === "gemini" ? "Gemini" : "OpenAI"} API 키가 설정되지 않았어요. 다른 엔진을 선택하거나 .env.local을 확인해 주세요.`
      );
      return;
    }

    let stream: MediaStream | null = null;
    try {
      // 2. Acquire mic BEFORE any await fetch() on iOS Safari
      stream = await acquireMicStream();
      playFeedbackTone("start");
      await connectRealtimeAdapter(provider, "realtime", stream);
    } catch (err) {
      stopMediaStream(stream);
      playFeedbackTone("error");
      const msg = err instanceof Error ? err.message : "실시간 통역 연결에 실패했습니다.";
      setErrorBanner(msg);
      setState("idle");
    }
  };

  // Tap-to-Talk Button Handler (Secondary Mode)
  const handlePttTap = async (direction: TurnDirection) => {
    unlockAudioContext();
    setErrorBanner(null);

    // If currently recording this direction -> stop & translate
    if (activePttDirection === direction) {
      playFeedbackTone("stop");
      setActivePttDirection(null);

      if (useHttpTurnFallback && httpRecorderRef.current) {
        const rec = httpRecorderRef.current;
        httpRecorderRef.current = null;
        setState("translating");
        try {
          const result = await rec.stopAndTranslate({
            foreignLang,
            direction,
            speechRate,
          });
          setState("idle");
          if (!result) {
            showToast("목소리가 들리지 않았어요. 다시 눌러 말씀해 주세요.");
            return;
          }
          handleTranscriptUpdate(result, true);
          // Play translated audio immediately
          if (result.audioBase64 && result.audioMimeType) {
            playBase64Audio(result.audioBase64, result.audioMimeType, result.id);
          } else {
            speakWithWebSpeechFallback(result.translatedText, result.targetLang, speechRate);
          }
        } catch (err) {
          playFeedbackTone("error");
          setState("idle");
          setErrorBanner(err instanceof Error ? err.message : "번역에 실패했습니다.");
        }
        return;
      }

      // Realtime PTT stop
      adapterRef.current?.stopSpeaking();
      return;
    }

    // If another direction is active, stop it first
    if (activePttDirection && activePttDirection !== direction) {
      await stopAllSessions(true);
    }

    // Start speaking (acquire mic synchronously first!)
    let stream: MediaStream | null = null;
    try {
      if (useHttpTurnFallback) {
        stream = await acquireMicStream();
        playFeedbackTone("start");
        const recorder = new HttpTurnRecorder();
        httpRecorderRef.current = recorder;
        recorder.start(stream, (lvl) => setAudioLevel(lvl));
        setActivePttDirection(direction);
        setState("listening");
        return;
      }

      if (!availableProviders[provider]) {
        setErrorBanner(
          `${provider === "gemini" ? "Gemini" : "OpenAI"} API 키가 설정되지 않았어요.`
        );
        return;
      }

      // Connect PTT realtime adapter if not yet connected
      if (!adapterRef.current) {
        stream = await acquireMicStream();
        playFeedbackTone("start");
        const adapter = await connectRealtimeAdapter(provider, "ptt", stream, direction);
        adapter.startSpeaking(direction);
        setActivePttDirection(direction);
      } else {
        playFeedbackTone("start");
        adapterRef.current.startSpeaking(direction);
        setActivePttDirection(direction);
      }
    } catch (err) {
      stopMediaStream(stream);
      playFeedbackTone("error");
      setActivePttDirection(null);
      setState("idle");
      setErrorBanner(err instanceof Error ? err.message : "마이크 시작에 실패했습니다.");
    }
  };

  const playBase64Audio = (base64: string, mimeType: string, itemId: string) => {
    try {
      replayAudioRef.current?.pause();
      const audio = new Audio(`data:${mimeType};base64,${base64}`);
      audio.setAttribute("playsinline", "true");
      audio.playbackRate = speechRate === "slow" ? 0.88 : speechRate === "fast" ? 1.12 : 1.0;
      replayAudioRef.current = audio;
      setReplayingId(itemId);
      audio.onended = () => setReplayingId(null);
      audio.onerror = () => setReplayingId(null);
      void audio.play().catch(() => setReplayingId(null));
    } catch {
      setReplayingId(null);
    }
  };

  const handleReplay = async (item: TranscriptItem) => {
    if (!item.translatedText) return;
    unlockAudioContext();

    if (item.audioBase64 && item.audioMimeType) {
      playBase64Audio(item.audioBase64, item.audioMimeType, item.id);
      return;
    }

    setReplayingId(item.id);
    try {
      const res = await fetch("/api/translate/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: item.translatedText, speechRate }),
      });
      if (!res.ok) throw new Error("fallback");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      replayAudioRef.current?.pause();
      const audio = new Audio(url);
      audio.setAttribute("playsinline", "true");
      replayAudioRef.current = audio;
      audio.onended = () => {
        URL.revokeObjectURL(url);
        setReplayingId(null);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        setReplayingId(null);
      };
      await audio.play();
    } catch {
      speakWithWebSpeechFallback(item.translatedText, item.targetLang, speechRate);
      setReplayingId(null);
    }
  };

  const handleProviderChange = async (next: EngineProvider) => {
    if (next === provider) return;
    if (!availableProviders[next]) {
      showToast(`${next === "gemini" ? "Gemini" : "OpenAI"} API 키가 아직 설정되지 않았어요.`);
      return;
    }
    const wasRunningRealtime = isSessionActive && mode === "realtime";
    await stopAllSessions(true);
    setProvider(next);
    setErrorBanner(null);
    showToast(`${next === "gemini" ? "Gemini" : "OpenAI"} 엔진으로 바꿨어요.`);

    if (wasRunningRealtime) {
      unlockAudioContext();
      let stream: MediaStream | null = null;
      try {
        stream = await acquireMicStream();
        await connectRealtimeAdapter(next, "realtime", stream);
      } catch (err) {
        stopMediaStream(stream);
        setErrorBanner(err instanceof Error ? err.message : "엔진 전환 연결에 실패했습니다.");
      }
    }
  };

  const handleModeChange = async (nextMode: SessionMode) => {
    if (nextMode === mode) return;
    await stopAllSessions(true);
    setMode(nextMode);
    setErrorBanner(null);
  };

  const handleForeignLangToggle = async () => {
    const nextLang: ForeignLanguage = foreignLang === "vi" ? "en" : "vi";
    const wasRunning = isSessionActive;
    if (wasRunning) await stopAllSessions(true);
    setForeignLang(nextLang);
    showToast(
      nextLang === "vi"
        ? "출력 언어를 🇻🇳 베트남어로 바꿨어요."
        : "출력 언어를 🇺🇸 영어로 바꿨어요."
    );
  };

  const handleClearHistory = async () => {
    await stopAllSessions(true);
    setHistory([]);
    setLiveItem(null);
    showToast("대화를 비우고 새 대화를 준비했어요.");
  };

  const handleInterrupt = () => {
    adapterRef.current?.interruptOutput();
    replayAudioRef.current?.pause();
    setReplayingId(null);
  };

  if (!authenticated) {
    return (
      <PinGate
        onSuccess={(avail) => {
          setAvailableProviders(avail);
          setProvider(avail.gemini || !avail.openai ? "gemini" : "openai");
          setAuthenticated(true);
        }}
      />
    );
  }

  const heroItem = liveItem || (history.length > 0 ? history[history.length - 1] : null);
  const pastItems = liveItem ? history : history.slice(0, -1);
  const alternateProvider: EngineProvider = provider === "gemini" ? "openai" : "gemini";
  const canFailover = availableProviders[alternateProvider];

  return (
    <div className="h-dvh flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden">
      <TopBar
        provider={provider}
        availableProviders={availableProviders}
        foreignLang={foreignLang}
        onProviderChange={handleProviderChange}
        onForeignLangToggle={handleForeignLangToggle}
        onFaceToFaceOpen={() => setFaceToFaceOpen(true)}
        onSettingsOpen={() => setSettingsOpen(true)}
      />

      {/* Mode Tabs */}
      <div className="w-full px-3 py-2 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
        <div className="max-w-2xl mx-auto grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-subtle)]">
          <button
            type="button"
            onClick={() => handleModeChange("realtime")}
            className={`h-10 rounded-xl font-extrabold text-sm sm:text-base flex items-center justify-center gap-1.5 transition-all ${
              mode === "realtime"
                ? "bg-[var(--bg-surface)] text-[var(--ko-accent)] shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>실시간 대화</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange("ptt")}
            className={`h-10 rounded-xl font-extrabold text-sm sm:text-base flex items-center justify-center gap-1.5 transition-all ${
              mode === "ptt"
                ? "bg-[var(--bg-surface)] text-[var(--fx-accent)] shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>눌러서 통역</span>
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-full bg-gray-900 text-white text-sm font-bold shadow-lg whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Main Scrollable Stage */}
      <main className="flex-1 overflow-y-auto px-4 py-4">
        <div className="max-w-2xl mx-auto flex flex-col gap-3 min-h-full justify-end">
          {/* Error Banner with One-Tap Failover */}
          {errorBanner && (
            <div className="p-4 rounded-2xl bg-[var(--state-danger-tint)] border border-[var(--state-danger)] text-[var(--state-danger)] flex flex-col gap-2.5">
              <div className="flex items-start gap-2 font-bold text-sm sm:text-base">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{errorBanner}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {canFailover && (
                  <button
                    type="button"
                    onClick={() => handleProviderChange(alternateProvider)}
                    className="px-3.5 py-2 rounded-xl bg-[var(--state-danger)] text-white text-sm font-extrabold flex items-center gap-1.5 active:scale-95"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>
                      {alternateProvider === "openai" ? "OpenAI로 바로 바꾸기" : "Gemini로 바로 바꾸기"}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  className="px-3 py-2 rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)] text-sm font-bold border border-[var(--border-subtle)]"
                >
                  닫기
                </button>
              </div>
            </div>
          )}

          {/* 30-Second Auto-Stop Warning */}
          {mode === "realtime" && isSessionActive && remainingSec <= 30 && (
            <div className="p-3 rounded-2xl bg-[var(--fx-tint)] border border-[var(--fx-border)] flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--fx-accent)]">
                {remainingSec}초 뒤 자동 종료돼요
              </span>
              <button
                type="button"
                onClick={() => setRemainingSec(MAX_SESSION_SECONDS)}
                className="px-3 py-1.5 rounded-xl bg-[var(--fx-accent)] text-white text-sm font-extrabold"
              >
                5분 연장
              </button>
            </div>
          )}

          {/* Past Conversation History */}
          {pastItems.length > 0 && (
            <div className="space-y-2.5">
              {pastItems.map((item) => {
                const isKo = item.speaker === "ko";
                return (
                  <div
                    key={item.id}
                    onClick={() => setFullscreenItem(item)}
                    className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-start justify-between gap-3 cursor-pointer active:opacity-80"
                  >
                    <div className="min-w-0">
                      {item.sourceText && (
                        <p className="text-sm text-[var(--text-secondary)] truncate">
                          {item.sourceText}
                        </p>
                      )}
                      <p
                        className="vi-safe text-lg font-bold mt-0.5"
                        style={{ color: isKo ? "var(--ko-accent)" : "var(--fx-accent)" }}
                      >
                        {item.translatedText}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleReplay(item);
                      }}
                      aria-label="다시 듣기"
                      className="w-10 h-10 rounded-xl bg-[var(--bg-subtle)] flex items-center justify-center shrink-0"
                    >
                      <Volume2 className="w-4.5 h-4.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Latest Hero Translation Card OR Friendly Empty Guide */}
          {heroItem ? (
            <HeroCard
              item={heroItem}
              replayingId={replayingId}
              onReplay={handleReplay}
              onExpand={(it) => setFullscreenItem(it)}
            />
          ) : (
            <div className="my-auto py-8 px-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center space-y-3">
              <p className="text-2xl font-extrabold">
                {mode === "realtime" ? "실시간 통역 준비 완료" : "눌러서 통역 준비 완료"}
              </p>
              <p className="text-base text-[var(--text-secondary)] leading-relaxed">
                {mode === "realtime" ? (
                  <>
                    아래 <strong>파란 버튼</strong>을 누르고 한국어로 말씀하세요.
                    <br />
                    상대방이 <strong>베트남어나 영어</strong>로 답하면 자동으로 통역해 드려요.
                  </>
                ) : (
                  <>
                    시끄러운 식당·시장에서는 아래 버튼을 <strong>한 번 눌러</strong> 말씀하시고,
                    <br />
                    말이 끝나면 <strong>다시 한 번</strong> 눌러 보내세요.
                  </>
                )}
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-2 text-sm font-semibold text-[var(--text-secondary)]">
                <span className="px-3 py-1 rounded-full bg-[var(--bg-subtle)]">
                  &ldquo;고수 빼고 주세요&rdquo;
                </span>
                <span className="px-3 py-1 rounded-full bg-[var(--bg-subtle)]">
                  &ldquo;얼마예요?&rdquo;
                </span>
                <span className="px-3 py-1 rounded-full bg-[var(--bg-subtle)]">
                  &ldquo;계산서 주세요&rdquo;
                </span>
              </div>
            </div>
          )}
          <div ref={scrollAnchorRef} />
        </div>
      </main>

      {/* Bottom Thumb-Zone Control Dock */}
      <footer className="w-full px-4 pt-3 safe-bottom bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <div className="max-w-2xl mx-auto">
          {/* Status Strip + Waveform */}
          <div className="flex items-center justify-between gap-2 mb-2.5 min-h-7">
            <div className="flex items-center gap-2 text-sm font-bold">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    state === "listening"
                      ? "var(--state-live)"
                      : state === "speaking"
                      ? "var(--state-speaking)"
                      : state === "translating" || state === "connecting"
                      ? "var(--fx-accent)"
                      : "var(--border-subtle)",
                }}
              />
              <span>
                {state === "connecting" && "통역기 연결 중..."}
                {state === "listening" &&
                  (mode === "realtime"
                    ? "듣고 있어요 (한·베·영 자동)"
                    : activePttDirection === "ko-to-foreign"
                    ? "🇰🇷 한국어 듣는 중..."
                    : "🇻🇳·🇺🇸 상대방 말 듣는 중...")}
                {state === "translating" && "번역하는 중..."}
                {state === "speaking" && "통역 음성 재생 중"}
                {(state === "idle" || state === "error") &&
                  (mode === "realtime"
                    ? "버튼을 눌러 실시간 통역을 시작하세요"
                    : useHttpTurnFallback
                    ? "약전파 안전 모드(HTTP) 활성"
                    : "버튼을 한 번 눌러 말하고, 끝나면 다시 누르세요")}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {mode === "ptt" && useHttpTurnFallback && (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold px-2 py-0.5 rounded-full bg-[var(--fx-tint)] text-[var(--fx-accent)]">
                  <Wifi className="w-3 h-3" /> 안전모드
                </span>
              )}
              {mode === "realtime" && isSessionActive && (
                <span className="text-xs font-mono font-bold text-[var(--text-secondary)]">
                  {formatTimer(remainingSec)}
                </span>
              )}
              {isSessionActive && (
                <AudioWaveform
                  level={audioLevel}
                  colorVar={state === "speaking" ? "var(--state-speaking)" : "var(--state-live)"}
                  active={state === "listening" || state === "speaking"}
                />
              )}
            </div>
          </div>

          {/* Mode-Specific Controls */}
          {mode === "realtime" ? (
            <div className="flex items-center gap-2.5">
              {state === "speaking" ? (
                <button
                  type="button"
                  onClick={handleInterrupt}
                  className="flex-1 h-[72px] rounded-2xl text-white font-extrabold text-xl flex items-center justify-center gap-2.5 shadow-md active:scale-[0.98] transition-transform"
                  style={{ backgroundColor: "var(--state-speaking)" }}
                >
                  <Hand className="w-6 h-6" />
                  <span>말 끊고 다시 듣기</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={state === "connecting"}
                  onClick={handleToggleRealtime}
                  className="relative flex-1 h-[72px] rounded-2xl text-white font-extrabold text-xl flex items-center justify-center gap-2.5 shadow-md active:scale-[0.98] transition-transform disabled:opacity-75"
                  style={{
                    backgroundColor: isSessionActive
                      ? "var(--state-danger)"
                      : "var(--ko-accent)",
                  }}
                >
                  {state === "listening" && (
                    <span
                      className="absolute inset-0 rounded-2xl border-4 animate-pulse-ring pointer-events-none"
                      style={{ borderColor: "var(--state-danger)" }}
                    />
                  )}
                  {state === "connecting" ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : isSessionActive ? (
                    <Square className="w-5 h-5 fill-current" />
                  ) : (
                    <Mic className="w-6 h-6" />
                  )}
                  <span>
                    {state === "connecting"
                      ? "연결 중..."
                      : isSessionActive
                      ? "실시간 통역 멈추기"
                      : "실시간 통역 시작"}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleClearHistory}
                title="새 대화 시작 (기록 비우기)"
                aria-label="새 대화 시작"
                className="w-16 h-[72px] rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] flex flex-col items-center justify-center gap-0.5 text-xs font-bold text-[var(--text-secondary)] active:scale-95"
              >
                <Trash2 className="w-5 h-5" />
                <span>새 대화</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {/* Korean Speak Button */}
              <button
                type="button"
                disabled={state === "connecting" || state === "translating"}
                onClick={() => handlePttTap("ko-to-foreign")}
                className="h-[76px] rounded-2xl text-white font-extrabold text-lg flex flex-col items-center justify-center gap-0.5 shadow-md active:scale-[0.98] transition-transform disabled:opacity-60"
                style={{
                  backgroundColor:
                    activePttDirection === "ko-to-foreign"
                      ? "var(--state-danger)"
                      : "var(--ko-accent)",
                }}
              >
                <span className="flex items-center gap-1.5">
                  {activePttDirection === "ko-to-foreign" ? (
                    <Square className="w-4.5 h-4.5 fill-current" />
                  ) : (
                    <Mic className="w-5 h-5" />
                  )}
                  <span>
                    {activePttDirection === "ko-to-foreign" ? "말 끝남 · 보내기" : "🇰🇷 한국어 말하기"}
                  </span>
                </span>
                <span className="text-xs font-semibold opacity-90">
                  {activePttDirection === "ko-to-foreign"
                    ? "다시 누르면 번역해요"
                    : foreignLang === "vi"
                    ? "→ 베트남어로 통역"
                    : "→ 영어로 통역"}
                </span>
              </button>

              {/* Foreign Listen Button (auto-detect Vietnamese or English) */}
              <button
                type="button"
                disabled={state === "connecting" || state === "translating"}
                onClick={() => handlePttTap("foreign-to-ko")}
                className="h-[76px] rounded-2xl text-white font-extrabold text-lg flex flex-col items-center justify-center gap-0.5 shadow-md active:scale-[0.98] transition-transform disabled:opacity-60"
                style={{
                  backgroundColor:
                    activePttDirection === "foreign-to-ko"
                      ? "var(--state-danger)"
                      : "var(--fx-accent)",
                }}
              >
                <span className="flex items-center gap-1.5">
                  {activePttDirection === "foreign-to-ko" ? (
                    <Square className="w-4.5 h-4.5 fill-current" />
                  ) : (
                    <Mic className="w-5 h-5" />
                  )}
                  <span>
                    {activePttDirection === "foreign-to-ko" ? "말 끝남 · 번역" : "🇻🇳·🇺🇸 상대방 듣기"}
                  </span>
                </span>
                <span className="text-xs font-semibold opacity-90">
                  {activePttDirection === "foreign-to-ko"
                    ? "다시 누르면 번역해요"
                    : "베트남어·영어 자동 인식"}
                </span>
              </button>
            </div>
          )}
        </div>
      </footer>

      {/* Face-to-Face 180° Split View (iPhone Duo Special) */}
      {faceToFaceOpen && (
        <FaceToFaceView
          latestItem={heroItem}
          state={state}
          provider={provider}
          foreignLang={foreignLang}
          audioLevel={audioLevel}
          onToggleRealtime={handleToggleRealtime}
          onForeignLangToggle={handleForeignLangToggle}
          onReplay={handleReplay}
          onClose={() => setFaceToFaceOpen(false)}
        />
      )}

      {/* Fullscreen Show-to-Local Modal */}
      <FullscreenModal
        item={fullscreenItem}
        onReplay={handleReplay}
        onClose={() => setFullscreenItem(null)}
      />

      {/* Settings Bottom Sheet */}
      <SettingsSheet
        open={settingsOpen}
        theme={theme}
        speechRate={speechRate}
        openaiQuality={openaiQuality}
        useHttpTurnFallback={useHttpTurnFallback}
        onThemeChange={setTheme}
        onSpeechRateChange={setSpeechRate}
        onOpenAIQualityChange={setOpenAIQuality}
        onHttpTurnFallbackChange={async (v) => {
          await stopAllSessions(true);
          setUseHttpTurnFallback(v);
        }}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
