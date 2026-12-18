import { getSharedAudioContext } from "./feedback";

/**
 * Must be invoked directly inside a click/touchend handler before any await fetch() on iOS Safari.
 */
export async function acquireMicStream(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("이 브라우저에서는 마이크 녹음을 지원하지 않습니다. Safari(HTTPS)로 열어 주세요.");
  }
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    },
  });
}

export function stopMediaStream(stream: MediaStream | null | undefined) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore
    }
  });
}

function int16BufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Captures 16kHz mono Int16 PCM chunks from an existing MediaStream using AudioWorklet
 * (with automatic ScriptProcessor fallback for older WebKit builds).
 */
export class PcmMicStreamer {
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private fallbackNode: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;
  private active = false;

  async start(
    stream: MediaStream,
    onPcmChunk: (base64Pcm16k: string) => void,
    onLevel?: (rms: number) => void
  ) {
    const ctx = getSharedAudioContext();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    this.sourceNode = ctx.createMediaStreamSource(stream);
    this.silentGain = ctx.createGain();
    this.silentGain.gain.value = 0;
    this.active = true;

    try {
      if (ctx.audioWorklet) {
        await ctx.audioWorklet.addModule("/pcm-processor.js");
        if (!this.active) return;
        this.workletNode = new AudioWorkletNode(ctx, "pcm-capture-processor");
        this.workletNode.port.onmessage = (event: MessageEvent<{ pcm?: ArrayBuffer; rms?: number }>) => {
          if (!this.active) return;
          if (typeof event.data.rms === "number") {
            onLevel?.(Math.min(1, event.data.rms * 4.5));
          }
          if (event.data.pcm) {
            onPcmChunk(int16BufferToBase64(event.data.pcm));
          }
        };
        this.sourceNode.connect(this.workletNode);
        this.workletNode.connect(this.silentGain);
        this.silentGain.connect(ctx.destination);
        return;
      }
    } catch {
      // Fall through to ScriptProcessor fallback
    }

    // Fallback: ScriptProcessorNode with linear downsampling to 16kHz
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const ratio = ctx.sampleRate / 16000;
    processor.onaudioprocess = (e) => {
      if (!this.active) return;
      const input = e.inputBuffer.getChannelData(0);
      let sumSq = 0;
      for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
      onLevel?.(Math.min(1, Math.sqrt(sumSq / input.length) * 4.5));

      const outLen = Math.floor(input.length / ratio);
      const pcm = new Int16Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const s = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)]));
        pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      onPcmChunk(int16BufferToBase64(pcm.buffer));
    };
    this.fallbackNode = processor;
    this.sourceNode.connect(processor);
    processor.connect(this.silentGain);
    this.silentGain.connect(ctx.destination);
  }

  stop() {
    this.active = false;
    try {
      this.workletNode?.port.close();
      this.workletNode?.disconnect();
    } catch {}
    try {
      this.fallbackNode?.disconnect();
    } catch {}
    try {
      this.sourceNode?.disconnect();
      this.silentGain?.disconnect();
    } catch {}
    this.workletNode = null;
    this.fallbackNode = null;
    this.sourceNode = null;
    this.silentGain = null;
  }
}

/**
 * Lightweight volume level monitor for WebRTC streams (OpenAI / HTTP recorder).
 */
export class AudioLevelMonitor {
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;

  start(stream: MediaStream, onLevel: (level: number) => void) {
    try {
      const ctx = getSharedAudioContext();
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      this.source = ctx.createMediaStreamSource(stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.source.connect(this.analyser);

      const data = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (!this.analyser) return;
        this.analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        onLevel(Math.min(1, Math.sqrt(sumSq / data.length) * 4.5));
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    } catch {
      // Ignore visual meter failure
    }
  }

  stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    try {
      this.source?.disconnect();
      this.analyser?.disconnect();
    } catch {}
    this.source = null;
    this.analyser = null;
  }
}
