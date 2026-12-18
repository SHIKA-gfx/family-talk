import { AudioLevelMonitor, stopMediaStream } from "@/lib/audio/mic-capture";
import { buildRealtimeInterpreterPrompt } from "@/lib/prompts";
import {
  inferTurnLanguages,
  type AdapterCallbacks,
  type AdapterConnectOptions,
  type RealtimeTranslatorAdapter,
  type TurnDirection,
} from "./types";

interface OpenAIServerEvent {
  type: string;
  delta?: string;
  transcript?: string;
  item_id?: string;
  response_id?: string;
  error?: { message?: string };
}

export class OpenAIRealtimeAdapter implements RealtimeTranslatorAdapter {
  readonly provider = "openai" as const;

  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private stream: MediaStream | null = null;
  private levelMonitor = new AudioLevelMonitor();
  private callbacks: AdapterCallbacks | null = null;
  private options: AdapterConnectOptions | null = null;

  private currentTurnId = "";
  private currentSourceText = "";
  private currentTranslatedText = "";
  private activeDirectionHint: TurnDirection | undefined;

  async connect(
    stream: MediaStream,
    options: AdapterConnectOptions,
    callbacks: AdapterCallbacks
  ): Promise<void> {
    this.stream = stream;
    this.options = options;
    this.callbacks = callbacks;
    this.activeDirectionHint = options.directionHint;

    callbacks.onStateChange("connecting");

    const pc = new RTCPeerConnection();
    this.pc = pc;

    // iOS Safari requires playsInline on audio element for clean speaker playback
    const audioEl = document.createElement("audio");
    audioEl.autoplay = true;
    audioEl.setAttribute("playsinline", "true");
    this.audioEl = audioEl;

    pc.ontrack = (event) => {
      if (event.streams[0]) {
        audioEl.srcObject = event.streams[0];
        audioEl.playbackRate =
          options.speechRate === "slow" ? 0.88 : options.speechRate === "fast" ? 1.12 : 1.0;
        void audioEl.play().catch(() => {});
      }
    };

    // For PTT mode, start with mic muted until user taps Speak
    stream.getAudioTracks().forEach((track) => {
      track.enabled = options.mode === "realtime";
      pc.addTrack(track, stream);
    });

    this.levelMonitor.start(stream, (lvl) => {
      const enabled = this.stream?.getAudioTracks().some((t) => t.enabled) ?? false;
      callbacks.onAudioLevel(enabled ? lvl : 0);
    });

    const dc = pc.createDataChannel("oai-events");
    this.dc = dc;

    dc.onopen = () => {
      callbacks.onStateChange(options.mode === "realtime" ? "listening" : "idle");
    };

    dc.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as OpenAIServerEvent;
        this.handleServerEvent(msg);
      } catch {
        // Ignore malformed event
      }
    };

    dc.onerror = () => {
      callbacks.onError("OpenAI 데이터 채널 연결에 문제가 발생했습니다.");
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        callbacks.onError("OpenAI 실시간 연결이 끊어졌습니다.");
      }
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (options.apiKey?.trim()) {
      headers["x-openai-api-key"] = options.apiKey.trim();
    }

    const res = await fetch("/api/session/openai", {
      method: "POST",
      headers,
      body: JSON.stringify({
        sdp: offer.sdp,
        foreignLang: options.foreignLang,
        mode: options.mode,
        speechRate: options.speechRate,
        quality: options.openaiQuality,
        directionHint: options.directionHint,
      }),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      await this.disconnect();
      throw new Error(errData.error || "OpenAI 세션 연결에 실패했습니다.");
    }

    const data = (await res.json()) as { sdpAnswer: string };
    await pc.setRemoteDescription({
      type: "answer",
      sdp: data.sdpAnswer,
    });
  }

  private ensureTurnId() {
    if (!this.currentTurnId) {
      this.currentTurnId = `oai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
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
        provider: "openai",
      },
      isFinal
    );

    if (isFinal) {
      this.currentTurnId = "";
      this.currentSourceText = "";
      this.currentTranslatedText = "";
    }
  }

  private handleServerEvent(msg: OpenAIServerEvent) {
    if (!this.callbacks || !this.options) return;

    switch (msg.type) {
      case "input_audio_buffer.speech_started": {
        this.currentTurnId = `oai-${Date.now()}`;
        this.currentSourceText = "";
        this.currentTranslatedText = "";
        this.callbacks.onStateChange("listening");
        break;
      }
      case "input_audio_buffer.speech_stopped": {
        this.callbacks.onStateChange("translating");
        break;
      }
      case "conversation.item.input_audio_transcription.delta": {
        if (msg.delta) {
          this.currentSourceText += msg.delta;
          this.emitTurn(false);
        }
        break;
      }
      case "conversation.item.input_audio_transcription.completed": {
        if (msg.transcript) {
          this.currentSourceText = msg.transcript;
          this.emitTurn(false);
        }
        break;
      }
      case "response.created": {
        this.callbacks.onStateChange("translating");
        break;
      }
      case "response.output_audio.delta":
      case "response.audio.delta":
      case "output_audio_buffer.started": {
        this.callbacks.onStateChange("speaking");
        break;
      }
      case "response.output_audio_transcript.delta":
      case "response.audio_transcript.delta": {
        if (msg.delta) {
          this.currentTranslatedText += msg.delta;
          this.callbacks.onStateChange("speaking");
          this.emitTurn(false);
        }
        break;
      }
      case "response.output_audio_transcript.done":
      case "response.audio_transcript.done": {
        if (msg.transcript) {
          this.currentTranslatedText = msg.transcript;
          this.emitTurn(true);
        }
        break;
      }
      case "output_audio_buffer.stopped":
      case "response.done": {
        if (this.currentTranslatedText) {
          this.emitTurn(true);
        }
        this.callbacks.onStateChange(this.options.mode === "realtime" ? "listening" : "idle");
        break;
      }
      case "error": {
        this.callbacks.onError(msg.error?.message || "OpenAI 실시간 통역 중 오류가 발생했습니다.");
        break;
      }
      default:
        break;
    }
  }

  private sendEvent(payload: Record<string, unknown>) {
    if (this.dc && this.dc.readyState === "open") {
      this.dc.send(JSON.stringify(payload));
    }
  }

  startSpeaking(direction: TurnDirection): void {
    if (!this.options || !this.stream) return;
    this.activeDirectionHint = direction;
    this.currentTurnId = `oai-${Date.now()}`;
    this.currentSourceText = "";
    this.currentTranslatedText = "";

    this.sendEvent({
      type: "session.update",
      session: {
        type: "realtime",
        instructions: buildRealtimeInterpreterPrompt(
          this.options.foreignLang,
          this.options.speechRate,
          direction
        ),
      },
    });
    this.sendEvent({ type: "input_audio_buffer.clear" });
    this.stream.getAudioTracks().forEach((track) => {
      track.enabled = true;
    });
    this.callbacks?.onStateChange("listening");
  }

  stopSpeaking(): void {
    if (!this.stream) return;
    this.stream.getAudioTracks().forEach((track) => {
      track.enabled = false;
    });
    this.callbacks?.onStateChange("translating");
    this.sendEvent({ type: "input_audio_buffer.commit" });
    this.sendEvent({ type: "response.create" });
  }

  interruptOutput(): void {
    this.sendEvent({ type: "response.cancel" });
    this.sendEvent({ type: "output_audio_buffer.clear" });
    if (this.options) {
      this.callbacks?.onStateChange(this.options.mode === "realtime" ? "listening" : "idle");
    }
  }

  async disconnect(): Promise<void> {
    this.levelMonitor.stop();
    try {
      this.dc?.close();
    } catch {}
    try {
      this.pc?.close();
    } catch {}
    if (this.audioEl) {
      this.audioEl.srcObject = null;
      this.audioEl = null;
    }
    stopMediaStream(this.stream);
    this.stream = null;
    this.dc = null;
    this.pc = null;
    this.callbacks?.onAudioLevel(0);
    this.callbacks?.onStateChange("idle");
  }
}
