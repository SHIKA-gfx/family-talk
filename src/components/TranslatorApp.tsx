"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  BookOpenCheck,
  Hand,
  Loader2,
  Mic,
  Radio,
  RefreshCw,
  Square,
  Star,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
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
import { ApiKeyModal, type StoredApiKeys } from "./ApiKeyModal";
import { FaceToFaceView } from "./FaceToFaceView";
import { FullscreenModal } from "./FullscreenModal";
import { HeroCard } from "./HeroCard";
import { OfflineView } from "./OfflineView";
import { PinGate } from "./PinGate";
import { SettingsSheet } from "./SettingsSheet";
import { TopBar } from "./TopBar";
import { VoiceOrb } from "./VoiceOrb";

const HISTORY_STORAGE_KEY = "family_talk_history_v1";
const FAVORITES_STORAGE_KEY = "family_talk_favorites_v1";
const PREFS_STORAGE_KEY = "family_talk_prefs_v1";
const API_KEYS_STORAGE_KEY = "family_talk_api_keys_v1";
const MAX_SESSION_SECONDS = 300; // 5-minute safety guardrail

type ActiveTab = "realtime" | "ptt" | "offline";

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
  const [serverProviders, setServerProviders] = useState(initialAvailableProviders);
  const [userKeys, setUserKeys] = useState<StoredApiKeys>({ gemini: "", openai: "" });
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  const availableProviders = {
    gemini: Boolean(userKeys.gemini.trim()) || serverProviders.gemini,
    openai: Boolean(userKeys.openai.trim()) || serverProviders.openai,
  };

  const [provider, setProvider] = useState<EngineProvider>(() =>
    initialAvailableProviders.gemini || !initialAvailableProviders.openai ? "gemini" : "openai"
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>("realtime");
  const [foreignLang, setForeignLang] = useState<ForeignLanguage>("vi");
  const [speechRate, setSpeechRate] = useState<SpeechRate>("normal");
  const [openaiQuality, setOpenAIQuality] = useState<OpenAIQuality>("mini");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [largeText, setLargeText] = useState(false);
  const [useHttpTurnFallback, setUseHttpTurnFallback] = useState(false);
  const [krwPer10kVnd, setKrwPer10kVnd] = useState(550);

  const [state, setState] = useState<TranslatorState>("idle");
  const [activePttDirection, setActivePttDirection] = useState<TurnDirection | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [remainingSec, setRemainingSec] = useState(MAX_SESSION_SECONDS);

  const [history, setHistory] = useState<TranscriptItem[]>([]);
  const [favorites, setFavorites] = useState<TranscriptItem[]>([]);
  const [liveItem, setLiveItem] = useState<TranscriptItem | null>(null);
  const [replayingId, setReplayingId] = useState<string | null>(null);
  // Papago/Google pattern: 1st tap normal speed -> 2nd tap within 6s plays slowly (0.72x)
  const [slowHintId, setSlowHintId] = useState<string | null>(null);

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
  const slowHintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isSessionActive = state !== "idle" && state !== "error";

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  // Register Service Worker for offline shell & phrasebook availability
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  // Live online / offline detection
  useEffect(() => {
    const syncNetwork = () => {
      const offlineNow = !navigator.onLine;
      setIsOffline(offlineNow);
      if (offlineNow) {
        showToast("인터넷이 끊겨 오프라인 모드로 전환했어요.");
        setActiveTab("offline");
      } else {
        showToast("인터넷이 다시 연결되었어요!");
      }
    };
    setIsOffline(!navigator.onLine);
    if (!navigator.onLine) {
      setActiveTab("offline");
    }
    window.addEventListener("online", syncNetwork);
    window.addEventListener("offline", syncNetwork);
    return () => {
      window.removeEventListener("online", syncNetwork);
      window.removeEventListener("offline", syncNetwork);
    };
  }, [showToast]);

  // Apply light/dark theme attribute on root element
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Restore persisted history, favorites, and user preferences
  useEffect(() => {
    try {
      const rawHistory = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (rawHistory) {
        const parsed = JSON.parse(rawHistory) as TranscriptItem[];
        if (Array.isArray(parsed)) setHistory(parsed.slice(-20));
      }
      const rawFavs = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (rawFavs) {
        const parsed = JSON.parse(rawFavs) as TranscriptItem[];
        if (Array.isArray(parsed)) setFavorites(parsed.slice(-50));
      }
      const rawPrefs = localStorage.getItem(PREFS_STORAGE_KEY);
      if (rawPrefs) {
        const prefs = JSON.parse(rawPrefs) as {
          theme?: "light" | "dark";
          largeText?: boolean;
          speechRate?: SpeechRate;
          krwPer10kVnd?: number;
        };
        if (prefs.theme === "dark" || prefs.theme === "light") setTheme(prefs.theme);
        if (typeof prefs.largeText === "boolean") setLargeText(prefs.largeText);
        if (prefs.speechRate) setSpeechRate(prefs.speechRate);
        if (typeof prefs.krwPer10kVnd === "number") setKrwPer10kVnd(prefs.krwPer10kVnd);
      }

      const rawKeys = localStorage.getItem(API_KEYS_STORAGE_KEY);
      let loadedKeys: StoredApiKeys = { gemini: "", openai: "" };
      if (rawKeys) {
        const parsed = JSON.parse(rawKeys) as Partial<StoredApiKeys>;
        loadedKeys = {
          gemini: typeof parsed.gemini === "string" ? parsed.gemini : "",
          openai: typeof parsed.openai === "string" ? parsed.openai : "",
        };
        setUserKeys(loadedKeys);
      }

      const hasGemini = Boolean(loadedKeys.gemini.trim()) || initialAvailableProviders.gemini;
      const hasOpenAI = Boolean(loadedKeys.openai.trim()) || initialAvailableProviders.openai;
      if (!hasGemini && hasOpenAI) {
        setProvider("openai");
      } else if (hasGemini) {
        setProvider("gemini");
      } else if (initialAuthenticated && navigator.onLine) {
        setApiKeyModalOpen(true);
      }
    } catch {
      // Ignore storage read errors
    }
  }, [initialAuthenticated, initialAvailableProviders.gemini, initialAvailableProviders.openai]);

  useEffect(() => {
    try {
      const compact = history.slice(-20).map((item) => ({
        ...item,
        audioBase64: undefined,
      }));
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(compact));
    } catch {}
  }, [history]);

  useEffect(() => {
    try {
      const compact = favorites.slice(-50).map((item) => ({
        ...item,
        audioBase64: undefined,
      }));
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(compact));
    } catch {}
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(
        PREFS_STORAGE_KEY,
        JSON.stringify({ theme, largeText, speechRate, krwPer10kVnd })
      );
    } catch {}
  }, [theme, largeText, speechRate, krwPer10kVnd]);

  useEffect(() => {
    if (activeTab !== "offline") {
      scrollAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [history.length, liveItem?.translatedText, activeTab]);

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
    } catch {}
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

  // Stop active session cleanly when app moves to background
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

  useEffect(() => {
    return () => {
      void stopAllSessions(true);
      if (slowHintTimerRef.current) clearTimeout(slowHintTimerRef.current);
    };
  }, [stopAllSessions]);

  // 5-minute safety session countdown
  useEffect(() => {
    if (!isSessionActive || activeTab !== "realtime") return;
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
  }, [isSessionActive, activeTab, stopAllSessions, showToast]);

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

  const isFavoriteText = useCallback(
    (translatedText: string) => favorites.some((f) => f.translatedText === translatedText),
    [favorites]
  );

  const handleToggleFavorite = useCallback(
    (item: TranscriptItem) => {
      if (!item.translatedText) return;
      setFavorites((prev) => {
        const exists = prev.some((f) => f.translatedText === item.translatedText);
        if (exists) {
          showToast("즐겨찾기에서 뺐어요.");
          return prev.filter((f) => f.translatedText !== item.translatedText);
        }
        showToast("★ 즐겨찾기에 저장했어요 (오프라인 사용 가능)");
        return [item, ...prev.slice(0, 49)];
      });
    },
    [showToast]
  );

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
          apiKey: targetProvider === "gemini" ? userKeys.gemini : userKeys.openai,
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
    [foreignLang, speechRate, openaiQuality, userKeys.gemini, userKeys.openai, handleTranscriptUpdate, requestWakeLock]
  );

  const handleToggleRealtime = async () => {
    unlockAudioContext();
    setErrorBanner(null);

    if (isOffline) {
      setActiveTab("offline");
      showToast("오프라인 상태예요. 오프라인 통역기를 사용해 주세요.");
      return;
    }

    if (isSessionActive) {
      await stopAllSessions(false);
      return;
    }

    if (!availableProviders[provider]) {
      setApiKeyModalOpen(true);
      showToast("먼저 사용할 AI API 키(Gemini 또는 OpenAI 중 1개)를 입력해 주세요.");
      return;
    }

    let stream: MediaStream | null = null;
    try {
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

  const handlePttTap = async (direction: TurnDirection) => {
    unlockAudioContext();
    setErrorBanner(null);

    if (isOffline) {
      setActiveTab("offline");
      showToast("인터넷이 없어 오프라인 통역기로 이동했어요.");
      return;
    }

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
            provider,
            geminiApiKey: userKeys.gemini,
            openaiApiKey: userKeys.openai,
          });
          setState("idle");
          if (!result) {
            showToast("목소리가 들리지 않았어요. 다시 눌러 말씀해 주세요.");
            return;
          }
          handleTranscriptUpdate(result, true);
          if (result.audioBase64 && result.audioMimeType) {
            playBase64Audio(result.audioBase64, result.audioMimeType, result.id, false);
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

      adapterRef.current?.stopSpeaking();
      return;
    }

    if (activePttDirection && activePttDirection !== direction) {
      await stopAllSessions(true);
    }

    let stream: MediaStream | null = null;
    try {
      if (useHttpTurnFallback) {
        if (!availableProviders.gemini && !availableProviders.openai) {
          setApiKeyModalOpen(true);
          showToast("먼저 사용할 AI API 키를 입력해 주세요.");
          return;
        }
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
        setApiKeyModalOpen(true);
        showToast("먼저 사용할 AI API 키를 입력해 주세요.");
        return;
      }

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

  // Arm 2-step slow replay hint (Papago / Google Translate pattern)
  const armSlowReplayHint = (id: string, playedSlow: boolean) => {
    if (slowHintTimerRef.current) clearTimeout(slowHintTimerRef.current);
    if (playedSlow) {
      setSlowHintId(null);
      return;
    }
    setSlowHintId(id);
    slowHintTimerRef.current = setTimeout(() => {
      setSlowHintId(null);
    }, 6500);
  };

  const playBase64Audio = (
    base64: string,
    mimeType: string,
    itemId: string,
    forceSlow: boolean
  ) => {
    try {
      replayAudioRef.current?.pause();
      const audio = new Audio(`data:${mimeType};base64,${base64}`);
      audio.setAttribute("playsinline", "true");
      audio.playbackRate = forceSlow
        ? 0.72
        : speechRate === "slow"
        ? 0.86
        : speechRate === "fast"
        ? 1.12
        : 1.0;
      replayAudioRef.current = audio;
      setReplayingId(itemId);
      audio.onended = () => setReplayingId(null);
      audio.onerror = () => setReplayingId(null);
      void audio.play().catch(() => setReplayingId(null));
    } catch {
      setReplayingId(null);
    }
  };

  const speakArbitraryText = async (params: {
    id: string;
    text: string;
    lang: "ko" | "vi" | "en";
    cachedBase64?: string;
    cachedMime?: string;
  }) => {
    if (!params.text) return;
    unlockAudioContext();

    const forceSlow = slowHintId === params.id;
    armSlowReplayHint(params.id, forceSlow);
    const effectiveRate: SpeechRate = forceSlow ? "slow" : speechRate;

    if (params.cachedBase64 && params.cachedMime) {
      playBase64Audio(params.cachedBase64, params.cachedMime, params.id, forceSlow);
      return;
    }

    // Offline OR no Gemini key available -> immediate zero-latency Web Speech synthesis
    if (isOffline || !availableProviders.gemini) {
      speakWithWebSpeechFallback(params.text, params.lang, effectiveRate);
      return;
    }

    setReplayingId(params.id);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (userKeys.gemini.trim()) {
        headers["x-gemini-api-key"] = userKeys.gemini.trim();
      }
      const res = await fetch("/api/translate/tts", {
        method: "POST",
        headers,
        body: JSON.stringify({ text: params.text, speechRate: effectiveRate }),
      });
      if (!res.ok) throw new Error("fallback");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      replayAudioRef.current?.pause();
      const audio = new Audio(url);
      audio.setAttribute("playsinline", "true");
      if (forceSlow) audio.playbackRate = 0.78;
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
      speakWithWebSpeechFallback(params.text, params.lang, effectiveRate);
      setReplayingId(null);
    }
  };

  const handleReplay = (item: TranscriptItem) => {
    void speakArbitraryText({
      id: item.id,
      text: item.translatedText,
      lang: item.targetLang,
      cachedBase64: item.audioBase64,
      cachedMime: item.audioMimeType,
    });
  };

  const handleProviderChange = async (next: EngineProvider) => {
    if (next === provider && availableProviders[next]) return;
    if (!availableProviders[next]) {
      setApiKeyModalOpen(true);
      showToast(`${next === "gemini" ? "Gemini" : "OpenAI"} API 키를 입력하면 바로 쓸 수 있어요.`);
      return;
    }
    const wasRunningRealtime = isSessionActive && activeTab === "realtime";
    await stopAllSessions(true);
    setProvider(next);
    setErrorBanner(null);
    showToast(`${next === "gemini" ? "Gemini" : "OpenAI"} 엔진으로 바꿨어요.`);

    if (wasRunningRealtime && !isOffline) {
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

  const handleTabChange = async (nextTab: ActiveTab) => {
    if (nextTab === activeTab) return;
    if (isOffline && nextTab !== "offline") {
      showToast("인터넷이 없어 오프라인 탭에서만 사용할 수 있어요.");
      return;
    }
    await stopAllSessions(true);
    setActiveTab(nextTab);
    setErrorBanner(null);
  };

  const handleForeignLangToggle = async () => {
    const nextLang: ForeignLanguage = foreignLang === "vi" ? "en" : "vi";
    if (isSessionActive) await stopAllSessions(true);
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

  const handleSaveApiKeys = async (nextKeys: StoredApiKeys) => {
    await stopAllSessions(true);
    setUserKeys(nextKeys);
    try {
      localStorage.setItem(API_KEYS_STORAGE_KEY, JSON.stringify(nextKeys));
    } catch {}

    const nextHasGemini = Boolean(nextKeys.gemini.trim()) || serverProviders.gemini;
    const nextHasOpenAI = Boolean(nextKeys.openai.trim()) || serverProviders.openai;

    if (nextHasGemini && !nextHasOpenAI) {
      setProvider("gemini");
    } else if (!nextHasGemini && nextHasOpenAI) {
      setProvider("openai");
    } else if (nextHasGemini && provider === "openai" && !nextKeys.openai.trim() && nextKeys.gemini.trim()) {
      setProvider("gemini");
    } else if (nextHasOpenAI && provider === "gemini" && !nextKeys.gemini.trim() && nextKeys.openai.trim()) {
      setProvider("openai");
    }

    setErrorBanner(null);
    if (nextHasGemini || nextHasOpenAI) {
      showToast("API 키를 브라우저에 저장했어요! 바로 통역할 수 있어요.");
    } else {
      showToast("저장된 API 키를 삭제했어요.");
    }
  };

  if (!authenticated) {
    return (
      <PinGate
        onSuccess={(avail) => {
          setServerProviders(avail);
          const hasGem = Boolean(userKeys.gemini.trim()) || avail.gemini;
          const hasOai = Boolean(userKeys.openai.trim()) || avail.openai;
          setProvider(hasGem || !hasOai ? "gemini" : "openai");
          setAuthenticated(true);
          if (!hasGem && !hasOai && !isOffline) {
            setApiKeyModalOpen(true);
          }
        }}
      />
    );
  }

  const heroItem = liveItem || (history.length > 0 ? history[history.length - 1] : null);
  const pastItems = liveItem ? history : history.slice(0, -1);
  const alternateProvider: EngineProvider = provider === "gemini" ? "openai" : "gemini";
  const canFailover = availableProviders[alternateProvider] && !isOffline;

  return (
    <div className="h-dvh flex flex-col coastal-mesh text-[var(--text-primary)] overflow-hidden">
      <TopBar
        provider={provider}
        availableProviders={availableProviders}
        foreignLang={foreignLang}
        isOffline={isOffline}
        onProviderChange={handleProviderChange}
        onForeignLangToggle={handleForeignLangToggle}
        onFaceToFaceOpen={() => setFaceToFaceOpen(true)}
        onApiKeyOpen={() => setApiKeyModalOpen(true)}
        onSettingsOpen={() => setSettingsOpen(true)}
      />

      {/* 3-Tab Floating Segmented Bar (Realtime · Button · Offline) */}
      <div className="w-full px-3 py-2 liquid-glass border-b z-20">
        <div className="max-w-2xl mx-auto grid grid-cols-3 gap-1 p-1 rounded-[18px] bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => handleTabChange("realtime")}
            className={`h-10 rounded-[14px] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "realtime"
                ? "bg-[var(--bg-surface)] text-[var(--ko-accent)] shadow-sm"
                : isOffline
                ? "text-[var(--text-secondary)] opacity-45"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" />
            <span>실시간</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("ptt")}
            className={`h-10 rounded-[14px] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all ${
              activeTab === "ptt"
                ? "bg-[var(--bg-surface)] text-[var(--fx-accent)] shadow-sm"
                : isOffline
                ? "text-[var(--text-secondary)] opacity-45"
                : "text-[var(--text-secondary)]"
            }`}
          >
            <Mic className="w-4 h-4 shrink-0" />
            <span>버튼 통역</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("offline")}
            className={`h-10 rounded-[14px] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all relative ${
              activeTab === "offline"
                ? "bg-[var(--bg-surface)] text-[var(--state-live)] shadow-sm"
                : "text-[var(--text-secondary)]"
            }`}
          >
            {isOffline ? (
              <WifiOff className="w-4 h-4 shrink-0 text-[var(--fx-accent)]" />
            ) : (
              <BookOpenCheck className="w-4 h-4 shrink-0" />
            )}
            <span>오프라인</span>
            {isOffline && (
              <span className="w-2 h-2 rounded-full bg-[var(--state-live)] absolute top-1.5 right-2" />
            )}
          </button>
        </div>
      </div>

      {/* Floating Pill Toast */}
      {toast && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-full bg-slate-900/92 text-white text-sm font-bold shadow-xl backdrop-blur-md whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Main Content Stage */}
      <main className="flex-1 overflow-y-auto px-4 py-4">
        {activeTab === "offline" ? (
          <OfflineView
            foreignLang={foreignLang}
            isOffline={isOffline}
            largeText={largeText}
            krwPer10kVnd={krwPer10kVnd}
            favorites={favorites}
            history={history}
            replayingId={replayingId}
            slowHintId={slowHintId}
            onSpeakText={(p) => void speakArbitraryText(p)}
            onExpand={(item) => setFullscreenItem(item)}
            onToggleFavorite={handleToggleFavorite}
            isFavorite={isFavoriteText}
          />
        ) : (
          <div className="max-w-2xl mx-auto flex flex-col gap-3.5 min-h-full justify-end">
            {/* Error Banner with One-Tap Failover OR Offline Jump */}
            {errorBanner && (
              <div className="p-4 rounded-[24px] bg-[var(--state-danger-tint)] border border-[var(--state-danger)] text-[var(--state-danger)] flex flex-col gap-2.5 shadow-sm">
                <div className="flex items-start gap-2 font-bold text-sm sm:text-base">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{errorBanner}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canFailover && (
                    <button
                      type="button"
                      onClick={() => handleProviderChange(alternateProvider)}
                      className="px-3.5 py-2 rounded-[14px] bg-[var(--state-danger)] text-white text-sm font-extrabold flex items-center gap-1.5 active:scale-95"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>
                        {alternateProvider === "openai"
                          ? "OpenAI로 바로 바꾸기"
                          : "Gemini로 바로 바꾸기"}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorBanner(null);
                      setActiveTab("offline");
                    }}
                    className="px-3.5 py-2 rounded-[14px] bg-[var(--bg-surface)] text-[var(--text-primary)] text-sm font-extrabold border border-[var(--border-subtle)]"
                  >
                    오프라인 회화 쓰기
                  </button>
                </div>
              </div>
            )}

            {/* 30-Second Auto-Stop Guardrail Banner */}
            {activeTab === "realtime" && isSessionActive && remainingSec <= 30 && (
              <div className="p-3.5 rounded-[20px] bg-[var(--fx-tint)] border border-[var(--fx-border)] flex items-center justify-between gap-2 shadow-sm">
                <span className="text-sm font-extrabold text-[var(--fx-accent)] tabular-nums">
                  {remainingSec}초 뒤 자동 종료돼요
                </span>
                <button
                  type="button"
                  onClick={() => setRemainingSec(MAX_SESSION_SECONDS)}
                  className="px-3.5 py-1.5 rounded-full bg-[var(--fx-accent)] text-white text-sm font-extrabold active:scale-95"
                >
                  5분 연장
                </button>
              </div>
            )}

            {/* Compact Past Conversation History */}
            {pastItems.length > 0 && (
              <div className="space-y-2.5">
                {pastItems.map((item) => {
                  const isKo = item.speaker === "ko";
                  const fav = isFavoriteText(item.translatedText);
                  return (
                    <div
                      key={item.id}
                      onClick={() => setFullscreenItem(item)}
                      className="p-4 rounded-[22px] ceramic-card border border-[var(--border-subtle)] flex items-start justify-between gap-3 cursor-pointer active:scale-[0.99] transition-transform"
                    >
                      <div className="min-w-0">
                        {item.sourceText && (
                          <p className="text-sm text-[var(--text-secondary)] truncate">
                            {item.sourceText}
                          </p>
                        )}
                        <p
                          className={`vi-safe font-extrabold mt-0.5 ${
                            largeText ? "text-xl" : "text-lg"
                          }`}
                          style={{ color: isKo ? "var(--ko-accent)" : "var(--fx-accent)" }}
                        >
                          {item.translatedText}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleFavorite(item);
                          }}
                          aria-label="즐겨찾기"
                          className="w-9 h-9 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center"
                        >
                          <Star
                            className="w-4 h-4"
                            style={{
                              color: fav ? "var(--state-gold)" : "var(--text-secondary)",
                              fill: fav ? "var(--state-gold)" : "none",
                            }}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleReplay(item);
                          }}
                          aria-label="다시 듣기"
                          className="w-9 h-9 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Latest Hero Card OR Interactive Voice Orb Welcome Stage */}
            {heroItem ? (
              <HeroCard
                item={heroItem}
                largeText={largeText}
                replayingId={replayingId}
                slowHintId={slowHintId}
                isFavorite={isFavoriteText(heroItem.translatedText)}
                onReplay={handleReplay}
                onExpand={(it) => setFullscreenItem(it)}
                onToggleFavorite={handleToggleFavorite}
              />
            ) : (
              <div className="my-auto py-8 px-6 rounded-[30px] ceramic-card border border-[var(--border-subtle)] flex flex-col items-center text-center gap-4">
                <VoiceOrb
                  state={state}
                  level={audioLevel}
                  size="lg"
                  onClick={activeTab === "realtime" ? handleToggleRealtime : undefined}
                  ariaLabel="실시간 통역 바로 시작"
                />
                <div className="space-y-1.5">
                  <h2 className="text-2xl font-black tracking-tight">
                    {activeTab === "realtime"
                      ? isSessionActive
                        ? "편하게 말씀하세요"
                        : "실시간 통역 준비 완료"
                      : "소음 환경용 버튼 통역"}
                  </h2>
                  <p className="text-base text-[var(--text-secondary)] leading-relaxed vi-safe max-w-sm">
                    {activeTab === "realtime" ? (
                      <>
                        오브나 아래 <strong>파란 버튼</strong>을 누르고 말씀하세요.
                        <br />
                        한국어·베트남어·영어를 자동으로 알아듣고 통역해요.
                      </>
                    ) : (
                      <>
                        야시장·식당처럼 시끄러운 곳에서 버튼을 <strong>한 번 눌러</strong> 말하고,
                        끝나면 <strong>다시 한 번</strong> 눌러 보내세요.
                      </>
                    )}
                  </p>
                </div>

                {/* Quick Jump Chips to Offline Phrasebook */}
                <div className="flex flex-wrap justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab("offline")}
                    className="px-3.5 py-1.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs font-extrabold text-[var(--text-secondary)] active:scale-95"
                  >
                    🍜 고수 빼기·주문 조립
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("offline")}
                    className="px-3.5 py-1.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-xs font-extrabold text-[var(--text-secondary)] active:scale-95"
                  >
                    💵 베트남 동(₫) 원화 환산
                  </button>
                </div>
              </div>
            )}
            <div ref={scrollAnchorRef} />
          </div>
        )}
      </main>

      {/* Bottom Floating Liquid Glass Thumb-Zone Dock (Hidden on Offline Tab to Maximize List Space) */}
      {activeTab !== "offline" && (
        <footer
          className="w-full px-4 pt-3 safe-bottom liquid-glass border-t z-20"
          style={{ boxShadow: "var(--shadow-dock)" }}
        >
          <div className="max-w-2xl mx-auto">
            {/* Status Strip + Waveform */}
            <div className="flex items-center justify-between gap-2 mb-2.5 min-h-7">
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    state === "listening" ? "animate-pulse" : ""
                  }`}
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
                    (activeTab === "realtime"
                      ? "듣고 있어요 · 한·베·영 자동 감지"
                      : activePttDirection === "ko-to-foreign"
                      ? "🇰🇷 한국어 듣는 중..."
                      : "🇻🇳·🇺🇸 상대방 말 듣는 중...")}
                  {state === "translating" && "번역하는 중..."}
                  {state === "speaking" && "통역 음성 재생 중"}
                  {(state === "idle" || state === "error") &&
                    (activeTab === "realtime"
                      ? "버튼을 눌러 실시간 통역을 시작하세요"
                      : useHttpTurnFallback
                      ? "약전파 안전 모드(HTTP) 활성"
                      : "한 번 눌러 말하고, 끝나면 다시 누르세요")}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {activeTab === "ptt" && useHttpTurnFallback && (
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-[var(--fx-tint)] text-[var(--fx-accent)]">
                    <Wifi className="w-3 h-3" /> 안전모드
                  </span>
                )}
                {activeTab === "realtime" && isSessionActive && (
                  <span className="text-xs font-mono font-extrabold text-[var(--text-secondary)] tabular-nums">
                    {formatTimer(remainingSec)}
                  </span>
                )}
                {isSessionActive && (
                  <AudioWaveform
                    level={audioLevel}
                    colorVar={
                      state === "speaking" ? "var(--state-speaking)" : "var(--state-live)"
                    }
                    active={state === "listening" || state === "speaking"}
                  />
                )}
              </div>
            </div>

            {/* Mode-Specific Controls */}
            {activeTab === "realtime" ? (
              <div className="flex items-center gap-2.5">
                {state === "speaking" ? (
                  <button
                    type="button"
                    onClick={handleInterrupt}
                    className="flex-1 h-[70px] rounded-[22px] text-white font-extrabold text-xl flex items-center justify-center gap-2.5 shadow-lg active:scale-[0.98] transition-transform"
                    style={{
                      background: "linear-gradient(135deg, var(--state-speaking), #6366f1)",
                    }}
                  >
                    <Hand className="w-6 h-6" />
                    <span>말 끊고 다시 듣기</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={state === "connecting"}
                    onClick={handleToggleRealtime}
                    className="relative flex-1 h-[70px] rounded-[22px] text-white font-extrabold text-xl flex items-center justify-center gap-2.5 shadow-lg active:scale-[0.98] transition-transform disabled:opacity-75"
                    style={{
                      background: isSessionActive
                        ? "linear-gradient(135deg, var(--state-danger), #b91c1c)"
                        : "linear-gradient(135deg, var(--ko-accent), var(--ko-accent-deep))",
                    }}
                  >
                    {state === "listening" && (
                      <span
                        className="absolute inset-0 rounded-[22px] border-3 animate-pulse-ring pointer-events-none"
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
                  className="w-[66px] h-[70px] rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col items-center justify-center gap-0.5 text-xs font-extrabold text-[var(--text-secondary)] active:scale-95 shadow-xs"
                >
                  <Trash2 className="w-5 h-5" />
                  <span>새 대화</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={state === "connecting" || state === "translating"}
                  onClick={() => handlePttTap("ko-to-foreign")}
                  className="h-[74px] rounded-[22px] text-white font-extrabold text-lg flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-[0.98] transition-transform disabled:opacity-60"
                  style={{
                    background:
                      activePttDirection === "ko-to-foreign"
                        ? "linear-gradient(135deg, var(--state-danger), #b91c1c)"
                        : "linear-gradient(135deg, var(--ko-accent), var(--ko-accent-deep))",
                  }}
                >
                  <span className="flex items-center gap-1.5">
                    {activePttDirection === "ko-to-foreign" ? (
                      <Square className="w-4.5 h-4.5 fill-current" />
                    ) : (
                      <Mic className="w-5 h-5" />
                    )}
                    <span>
                      {activePttDirection === "ko-to-foreign"
                        ? "말 끝남 · 보내기"
                        : "🇰🇷 한국어 말하기"}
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

                <button
                  type="button"
                  disabled={state === "connecting" || state === "translating"}
                  onClick={() => handlePttTap("foreign-to-ko")}
                  className="h-[74px] rounded-[22px] text-white font-extrabold text-lg flex flex-col items-center justify-center gap-0.5 shadow-lg active:scale-[0.98] transition-transform disabled:opacity-60"
                  style={{
                    background:
                      activePttDirection === "foreign-to-ko"
                        ? "linear-gradient(135deg, var(--state-danger), #b91c1c)"
                        : "linear-gradient(135deg, var(--fx-accent), var(--fx-accent-deep))",
                  }}
                >
                  <span className="flex items-center gap-1.5">
                    {activePttDirection === "foreign-to-ko" ? (
                      <Square className="w-4.5 h-4.5 fill-current" />
                    ) : (
                      <Mic className="w-5 h-5" />
                    )}
                    <span>
                      {activePttDirection === "foreign-to-ko"
                        ? "말 끝남 · 번역"
                        : "🇻🇳·🇺🇸 상대방 듣기"}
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
      )}

      {/* Face-to-Face / Side-by-Side Split View (iPhone Duo Special) */}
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
        slowHintId={slowHintId}
        onReplay={handleReplay}
        onClose={() => setFullscreenItem(null)}
      />

      {/* Settings Bottom Sheet */}
      <SettingsSheet
        open={settingsOpen}
        theme={theme}
        largeText={largeText}
        speechRate={speechRate}
        openaiQuality={openaiQuality}
        useHttpTurnFallback={useHttpTurnFallback}
        krwPer10kVnd={krwPer10kVnd}
        availableProviders={availableProviders}
        onThemeChange={setTheme}
        onLargeTextChange={setLargeText}
        onSpeechRateChange={setSpeechRate}
        onOpenAIQualityChange={setOpenAIQuality}
        onHttpTurnFallbackChange={async (v) => {
          await stopAllSessions(true);
          setUseHttpTurnFallback(v);
        }}
        onExchangeRateChange={setKrwPer10kVnd}
        onOpenApiKeys={() => setApiKeyModalOpen(true)}
        onClose={() => setSettingsOpen(false)}
      />

      {/* BYOK API Key Setup Modal */}
      <ApiKeyModal
        open={apiKeyModalOpen}
        initialKeys={userKeys}
        serverHasKeys={serverProviders}
        onSave={(keys) => void handleSaveApiKeys(keys)}
        onUseOfflineOnly={() => setActiveTab("offline")}
        onClose={() => setApiKeyModalOpen(false)}
      />
    </div>
  );
}
