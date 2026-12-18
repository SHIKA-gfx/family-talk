import { getSharedAudioContext } from "./feedback";
import type { SpeechRate } from "@/lib/prompts";

/**
 * Gapless 24kHz Int16 PCM stream player for Gemini Live audio chunks.
 */
export class PcmStreamPlayer {
  private nextPlayTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();
  private playing = false;
  private playbackRate = 1.0;
  private onStateChange?: (playing: boolean) => void;

  constructor(onStateChange?: (playing: boolean) => void) {
    this.onStateChange = onStateChange;
  }

  setSpeechRate(rate: SpeechRate) {
    this.playbackRate = rate === "slow" ? 0.88 : rate === "fast" ? 1.12 : 1.0;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  enqueueBase64Pcm(base64: string, sampleRate = 24000) {
    const ctx = getSharedAudioContext();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    const sampleCount = Math.floor(bytes.byteLength / 2);
    if (sampleCount === 0) return;

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const float32 = new Float32Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      float32[i] = view.getInt16(i * 2, true) / 32768;
    }

    const audioBuffer = ctx.createBuffer(1, sampleCount, sampleRate);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.playbackRate.value = this.playbackRate;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, this.nextPlayTime);
    const duration = audioBuffer.duration / this.playbackRate;
    this.nextPlayTime = startAt + duration;

    this.activeSources.add(source);
    if (!this.playing) {
      this.playing = true;
      this.onStateChange?.(true);
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.playing = false;
        this.nextPlayTime = 0;
        this.onStateChange?.(false);
      }
    };

    source.start(startAt);
  }

  interrupt() {
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
    if (this.playing) {
      this.playing = false;
      this.onStateChange?.(false);
    }
  }
}
