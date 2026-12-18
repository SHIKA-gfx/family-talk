import type { SpeechRate } from "@/lib/prompts";

let sharedCtx: AudioContext | null = null;

export function getSharedAudioContext(): AudioContext {
  if (typeof window === "undefined") {
    throw new Error("AudioContext is only available in the browser.");
  }
  if (!sharedCtx || sharedCtx.state === "closed") {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    // Do NOT force sampleRate on iOS Safari to avoid hardware resampling failures
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

/**
 * Must be called synchronously inside a user click/touchend handler on iOS Safari.
 */
export function unlockAudioContext(): AudioContext {
  const ctx = getSharedAudioContext();
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

/**
 * Short synthesized tone for tactile-like audio feedback (iOS Safari lacks navigator.vibrate).
 */
export function playFeedbackTone(kind: "start" | "stop" | "error") {
  try {
    const ctx = getSharedAudioContext();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";

    if (kind === "start") {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } else if (kind === "stop") {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.1, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } else {
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.setValueAtTime(220, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  } catch {
    // Ignore audio feedback errors
  }
}

export function speakWithWebSpeechFallback(
  text: string,
  lang: "ko" | "vi" | "en",
  speechRate: SpeechRate = "normal"
) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === "ko" ? "ko-KR" : lang === "vi" ? "vi-VN" : "en-US";
    utter.rate = speechRate === "slow" ? 0.85 : speechRate === "fast" ? 1.15 : 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore fallback errors
  }
}
