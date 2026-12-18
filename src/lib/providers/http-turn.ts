import { AudioLevelMonitor, stopMediaStream } from "@/lib/audio/mic-capture";
import type { ForeignLanguage, SpeechRate } from "@/lib/prompts";
import type { TranscriptItem, TurnDirection } from "./types";

/**
 * Weak-network safe HTTP single-turn recorder (uses MediaRecorder with iOS Safari MP4 fallback).
 */
export class HttpTurnRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private stream: MediaStream | null = null;
  private mimeType = "audio/mp4";
  private levelMonitor = new AudioLevelMonitor();

  start(stream: MediaStream, onLevel: (lvl: number) => void) {
    this.stream = stream;
    this.chunks = [];

    if (typeof MediaRecorder === "undefined") {
      stopMediaStream(stream);
      throw new Error("이 브라우저에서는 녹음 기능을 지원하지 않습니다.");
    }

    if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
      this.mimeType = "audio/webm;codecs=opus";
    } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
      this.mimeType = "audio/mp4";
    } else {
      this.mimeType = "";
    }

    const recorder = this.mimeType
      ? new MediaRecorder(stream, { mimeType: this.mimeType })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    this.recorder = recorder;
    this.levelMonitor.start(stream, onLevel);
    recorder.start();
  }

  async stopAndTranslate(params: {
    foreignLang: ForeignLanguage;
    direction: TurnDirection;
    speechRate: SpeechRate;
    provider?: "gemini" | "openai";
    geminiApiKey?: string;
    openaiApiKey?: string;
  }): Promise<TranscriptItem | null> {
    const recorder = this.recorder;
    this.levelMonitor.stop();

    const blob = await new Promise<Blob>((resolve, reject) => {
      if (!recorder) {
        reject(new Error("녹음이 시작되지 않았습니다."));
        return;
      }
      recorder.onstop = () => {
        const finalType = recorder.mimeType || this.mimeType || "audio/mp4";
        resolve(new Blob(this.chunks, { type: finalType }));
      };
      recorder.onerror = () => reject(new Error("녹음 종료 중 오류가 발생했습니다."));
      try {
        if (recorder.state !== "inactive") {
          recorder.stop();
        } else {
          resolve(new Blob(this.chunks, { type: this.mimeType || "audio/mp4" }));
        }
      } catch (e) {
        reject(e);
      }
    }).finally(() => {
      stopMediaStream(this.stream);
      this.stream = null;
      this.recorder = null;
    });

    if (blob.size < 400) return null;

    const formData = new FormData();
    formData.append("audio", blob, blob.type.includes("webm") ? "turn.webm" : "turn.mp4");
    formData.append("foreignLang", params.foreignLang);
    formData.append("direction", params.direction);
    formData.append("speechRate", params.speechRate);
    if (params.provider) {
      formData.append("provider", params.provider);
    }

    const headers: Record<string, string> = {};
    if (params.geminiApiKey?.trim()) headers["x-gemini-api-key"] = params.geminiApiKey.trim();
    if (params.openaiApiKey?.trim()) headers["x-openai-api-key"] = params.openaiApiKey.trim();

    const res = await fetch("/api/translate/turn", {
      method: "POST",
      headers,
      body: formData,
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || "약전파 번역 요청에 실패했습니다.");
    }

    const data = (await res.json()) as {
      empty?: boolean;
      sourceLang: "ko" | "vi" | "en";
      targetLang: "ko" | "vi" | "en";
      sourceText: string;
      translatedText: string;
      audioBase64?: string;
      audioMimeType?: string;
    };

    if (data.empty || !data.translatedText) return null;

    return {
      id: `http-${Date.now()}`,
      speaker: params.direction === "ko-to-foreign" ? "ko" : "foreign",
      sourceLang: data.sourceLang,
      targetLang: data.targetLang,
      sourceText: data.sourceText,
      translatedText: data.translatedText,
      timestamp: Date.now(),
      provider: "http-fallback",
      audioBase64: data.audioBase64,
      audioMimeType: data.audioMimeType,
    };
  }

  cancel() {
    this.levelMonitor.stop();
    try {
      if (this.recorder && this.recorder.state !== "inactive") {
        this.recorder.stop();
      }
    } catch {}
    stopMediaStream(this.stream);
    this.stream = null;
    this.recorder = null;
  }
}
