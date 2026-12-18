import {
  GoogleGenAI,
  Modality,
  type LiveConnectConfig,
  type LiveServerMessage,
  type Session,
} from "@google/genai";
import { PcmMicStreamer, stopMediaStream } from "@/lib/audio/mic-capture";
import { PcmStreamPlayer } from "@/lib/audio/pcm-player";
import { buildRealtimeInterpreterPrompt } from "@/lib/prompts";
import {
  inferTurnLanguages,
  type AdapterCallbacks,
  type AdapterConnectOptions,
  type RealtimeTranslatorAdapter,
  type TurnDirection,
} from "./types";

export class GeminiLiveAdapter implements RealtimeTranslatorAdapter {
  readonly provider = "gemini" as const;

  private session: Session | null = null;
  private stream: MediaStream | null = null;
  private micStreamer = new PcmMicStreamer();
  private player: PcmStreamPlayer | null = null;
  private callbacks: AdapterCallbacks | null = null;
  private options: AdapterConnectOptions | null = null;

  private isConnected = false;
  private pttActive = false;
  private activeDirectionHint: TurnDirection | undefined;

  private currentTurnId = "";
  private currentSourceText = "";
  private currentTranslatedText = "";

  async connect(
    stream: MediaStream,
    options: AdapterConnectOptions,
    callbacks: AdapterCallbacks
  ): Promise<void> {
    this.stream = stream;
    this.options = options;
    this.callbacks = callbacks;
    this.activeDirectionHint = options.directionHint;
    this.pttActive = false;

    callbacks.onStateChange("connecting");

    const tokenRes = await fetch("/api/session/gemini", { method: "POST" });
    if (!tokenRes.ok) {
      const errData = (await tokenRes.json().catch(() => ({}))) as { error?: string };
      stopMediaStream(stream);
      throw new Error(errData.error || "Gemini 임시 토큰 발급에 실패했습니다.");
    }

    const { token, model, candidateModels } = (await tokenRes.json()) as {
      token: string;
      model: string;
      candidateModels?: string[];
    };

    const modelsToTry =
      candidateModels && candidateModels.length > 0 ? candidateModels : [model];

    this.player = new PcmStreamPlayer((playing) => {
      if (!this.isConnected) return;
      if (playing) {
        callbacks.onStateChange("speaking");
      } else {
        callbacks.onStateChange(options.mode === "realtime" ? "listening" : "idle");
      }
    });
    this.player.setSpeechRate(options.speechRate);

    const aiAlpha = new GoogleGenAI({
      apiKey: token,
      httpOptions: { apiVersion: "v1alpha" },
    });
    const aiBeta = new GoogleGenAI({
      apiKey: token,
      httpOptions: { apiVersion: "v1beta" },
    });

    const promptText = buildRealtimeInterpreterPrompt(
      options.foreignLang,
      options.speechRate,
      options.directionHint
    );

    const buildConfig = (minimal: boolean): LiveConnectConfig => {
      const base: LiveConnectConfig = {
        responseModalities: [Modality.AUDIO],
        systemInstruction: {
          parts: [{ text: promptText }],
        },
      };

      if (!minimal) {
        base.speechConfig = {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Kore" },
          },
        };
        base.inputAudioTranscription = {};
        base.outputAudioTranscription = {};
      }

      if (options.mode === "ptt") {
        base.realtimeInputConfig = {
          automaticActivityDetection: {
            disabled: true,
          },
        };
      }

      return base;
    };

    let session: Session | null = null;
    const errorLog: string[] = [];

    // Try discovered Live models across v1alpha & v1beta and full/minimal configs
    const attempts: { modelId: string; api: "v1alpha" | "v1beta"; minimal: boolean }[] = [];
    for (const m of modelsToTry.slice(0, 3)) {
      attempts.push({ modelId: m, api: "v1alpha", minimal: false });
    }
    if (modelsToTry[0]) {
      attempts.push({ modelId: modelsToTry[0], api: "v1alpha", minimal: true });
      attempts.push({ modelId: modelsToTry[0], api: "v1beta", minimal: false });
    }

    for (const attempt of attempts.slice(0, 5)) {
      try {
        const client = attempt.api === "v1beta" ? aiBeta : aiAlpha;
        session = await client.live.connect({
          model: attempt.modelId,
          config: buildConfig(attempt.minimal),
          callbacks: {
            onopen: () => {
              this.isConnected = true;
              callbacks.onStateChange(options.mode === "realtime" ? "listening" : "idle");
            },
            onmessage: (message: LiveServerMessage) => {
              this.handleServerMessage(message);
            },
            onerror: (ev: ErrorEvent) => {
              if (this.isConnected) {
                callbacks.onError(ev.message || "Gemini 실시간 연결 오류가 발생했습니다.");
              }
            },
            onclose: (ev: CloseEvent) => {
              if (this.isConnected) {
                this.isConnected = false;
                if (ev.code !== 1000 && ev.reason) {
                  callbacks.onError(`연결이 종료되었어요 (${ev.code}): ${ev.reason}`);
                } else {
                  callbacks.onStateChange("idle");
                }
              }
            },
          },
        });
        break;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errorLog.push(`${attempt.modelId}(${attempt.api}${attempt.minimal ? ",min" : ""}): ${msg}`);
      }
    }

    if (!session) {
      stopMediaStream(stream);
      throw new Error(
        `Gemini Live 연결 실패 (v1.2) — ${errorLog[0] || "알 수 없는 오류"} | 후보: ${modelsToTry.join(", ")}`
      );
    }

    this.session = session;
    this.isConnected = true;
    callbacks.onStateChange(options.mode === "realtime" ? "listening" : "idle");

    await this.micStreamer.start(
      stream,
      (base64Pcm16k) => {
        if (!this.isConnected || !this.session) return;
        if (options.mode === "ptt" && !this.pttActive) return;
        if (options.mode === "realtime" && this.player?.isPlaying()) return;

        try {
          this.session.sendRealtimeInput({
            audio: {
              data: base64Pcm16k,
              mimeType: "audio/pcm;rate=16000",
            },
          });
        } catch {
          // Ignore send race during teardown
        }
      },
      (lvl) => {
        const active =
          options.mode === "realtime" ? !(this.player?.isPlaying() ?? false) : this.pttActive;
        callbacks.onAudioLevel(active ? lvl : 0);
      }
    );
  }

  private ensureTurnId() {
    if (!this.currentTurnId) {
      this.currentTurnId = `gem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    }
  }

  private emitTurn(isFinal: boolean) {
    if (!this.callbacks || !this.options) return;
    if (!this.currentSourceText && !this.currentTranslatedText) return;
    this.ensureTurnId();

    const langs = inferTurnLanguages(
      this.currentSourceText,
      this.currentTranslatedText,
      this.options.foreignLang,
      this.options.mode === "ptt" ? this.activeDirectionHint : undefined
    );

    this.callbacks.onTranscriptUpdate(
      {
        id: this.currentTurnId,
        speaker: langs.speaker,
        sourceLang: langs.sourceLang,
        targetLang: langs.targetLang,
        sourceText: this.currentSourceText.trim(),
        translatedText: this.currentTranslatedText.trim(),
        timestamp: Date.now(),
        provider: "gemini",
      },
      isFinal
    );

    if (isFinal) {
      this.currentTurnId = "";
      this.currentSourceText = "";
      this.currentTranslatedText = "";
    }
  }

  private handleServerMessage(msg: LiveServerMessage) {
    const sc = msg.serverContent;
    if (!sc || !this.callbacks) return;

    if (sc.interrupted) {
      this.player?.interrupt();
    }

    if (sc.inputTranscription?.text) {
      this.currentSourceText += sc.inputTranscription.text;
      this.emitTurn(false);
    } else if (sc.interimInputTranscription?.text) {
      this.currentSourceText = sc.interimInputTranscription.text;
      this.emitTurn(false);
    }

    if (sc.outputTranscription?.text) {
      this.currentTranslatedText += sc.outputTranscription.text;
      this.emitTurn(false);
    }

    const parts = sc.modelTurn?.parts;
    if (parts?.length) {
      for (const part of parts) {
        if (part.inlineData?.data) {
          this.player?.enqueueBase64Pcm(part.inlineData.data, 24000);
        }
      }
    }

    if (sc.turnComplete) {
      this.emitTurn(true);
      if (!this.player?.isPlaying() && this.options) {
        this.callbacks.onStateChange(this.options.mode === "realtime" ? "listening" : "idle");
      }
    }
  }

  startSpeaking(direction: TurnDirection): void {
    if (!this.session || !this.isConnected) return;
    this.player?.interrupt();
    this.activeDirectionHint = direction;
    this.currentTurnId = `gem-${Date.now()}`;
    this.currentSourceText = "";
    this.currentTranslatedText = "";
    this.pttActive = true;

    try {
      this.session.sendRealtimeInput({ activityStart: {} });
    } catch {}
    this.callbacks?.onStateChange("listening");
  }

  stopSpeaking(): void {
    if (!this.session || !this.isConnected) return;
    this.pttActive = false;
    this.callbacks?.onStateChange("translating");
    try {
      this.session.sendRealtimeInput({ activityEnd: {} });
    } catch {}
  }

  interruptOutput(): void {
    this.player?.interrupt();
    if (this.options) {
      this.callbacks?.onStateChange(this.options.mode === "realtime" ? "listening" : "idle");
    }
  }

  async disconnect(): Promise<void> {
    this.isConnected = false;
    this.pttActive = false;
    this.micStreamer.stop();
    this.player?.interrupt();
    try {
      this.session?.close();
    } catch {}
    stopMediaStream(this.stream);
    this.session = null;
    this.stream = null;
    this.callbacks?.onAudioLevel(0);
    this.callbacks?.onStateChange("idle");
  }
}
