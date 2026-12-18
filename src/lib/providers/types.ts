import type { ForeignLanguage, SpeechRate } from "@/lib/prompts";

export type EngineProvider = "gemini" | "openai";
export type SessionMode = "realtime" | "ptt";
export type TranslatorState = "idle" | "connecting" | "listening" | "translating" | "speaking" | "error";
export type TurnDirection = "ko-to-foreign" | "foreign-to-ko";
export type OpenAIQuality = "mini" | "hq";

export interface TranscriptItem {
  id: string;
  speaker: "ko" | "foreign";
  sourceLang: "ko" | "vi" | "en";
  targetLang: "ko" | "vi" | "en";
  sourceText: string;
  translatedText: string;
  timestamp: number;
  provider: EngineProvider | "http-fallback" | "offline";
  pronunciation?: string;
  audioBase64?: string;
  audioMimeType?: string;
}

export interface AdapterConnectOptions {
  mode: SessionMode;
  foreignLang: ForeignLanguage;
  speechRate: SpeechRate;
  openaiQuality: OpenAIQuality;
  directionHint?: TurnDirection;
  apiKey?: string;
}

export interface AdapterCallbacks {
  onTranscriptUpdate: (item: TranscriptItem, isFinal: boolean) => void;
  onStateChange: (state: TranslatorState) => void;
  onAudioLevel: (level: number) => void;
  onError: (message: string) => void;
}

export interface RealtimeTranslatorAdapter {
  readonly provider: EngineProvider;
  connect(stream: MediaStream, options: AdapterConnectOptions, callbacks: AdapterCallbacks): Promise<void>;
  startSpeaking(direction: TurnDirection): void;
  stopSpeaking(): void;
  interruptOutput(): void;
  disconnect(): Promise<void>;
}

const HANGUL_REGEX = /[\uAC00-\uD7A3\u1100-\u11FF\u3130-\u318F]/;
const VIETNAMESE_DIACRITIC_REGEX =
  /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

export function detectTextLanguage(
  text: string,
  fallbackForeign: ForeignLanguage
): "ko" | "vi" | "en" {
  if (HANGUL_REGEX.test(text)) return "ko";
  if (VIETNAMESE_DIACRITIC_REGEX.test(text)) return "vi";
  return fallbackForeign;
}

export function inferTurnLanguages(
  sourceText: string,
  translatedText: string,
  foreignLang: ForeignLanguage,
  directionHint?: TurnDirection
): { speaker: "ko" | "foreign"; sourceLang: "ko" | "vi" | "en"; targetLang: "ko" | "vi" | "en" } {
  if (directionHint === "ko-to-foreign") {
    return { speaker: "ko", sourceLang: "ko", targetLang: foreignLang };
  }
  if (directionHint === "foreign-to-ko") {
    const src = sourceText ? detectTextLanguage(sourceText, foreignLang) : foreignLang;
    return { speaker: "foreign", sourceLang: src === "ko" ? foreignLang : src, targetLang: "ko" };
  }

  // Realtime auto-detect mode
  if (translatedText && HANGUL_REGEX.test(translatedText)) {
    const src = sourceText ? detectTextLanguage(sourceText, foreignLang) : foreignLang;
    return { speaker: "foreign", sourceLang: src === "ko" ? foreignLang : src, targetLang: "ko" };
  }
  if (sourceText && HANGUL_REGEX.test(sourceText)) {
    return { speaker: "ko", sourceLang: "ko", targetLang: foreignLang };
  }
  if (translatedText) {
    const tgt = detectTextLanguage(translatedText, foreignLang);
    if (tgt !== "ko") {
      return { speaker: "ko", sourceLang: "ko", targetLang: tgt };
    }
  }
  return { speaker: "ko", sourceLang: "ko", targetLang: foreignLang };
}
