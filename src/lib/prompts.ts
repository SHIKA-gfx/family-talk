export type ForeignLanguage = "vi" | "en";
export type SpeechRate = "slow" | "normal" | "fast";

const LANG_NAMES: Record<ForeignLanguage, string> = {
  vi: "Vietnamese (Tiếng Việt, polite natural Southern/Central travel tone suitable for Nha Trang)",
  en: "English (clear, polite, simple conversational English)",
};

const RATE_INSTRUCTIONS: Record<SpeechRate, string> = {
  slow: "Speak slightly slower and very clearly so older travelers and locals can hear every word easily.",
  normal: "Speak at a natural, clear conversational pace.",
  fast: "Speak concisely and briskly without sacrificing clarity.",
};

export function buildRealtimeInterpreterPrompt(
  foreignLang: ForeignLanguage,
  speechRate: SpeechRate = "normal",
  directionHint?: "ko-to-foreign" | "foreign-to-ko"
): string {
  const targetForeign = LANG_NAMES[foreignLang];

  const directionRule =
    directionHint === "ko-to-foreign"
      ? `- The speaker is speaking Korean. Translate ONLY into ${targetForeign}.`
      : directionHint === "foreign-to-ko"
      ? `- The speaker is speaking Vietnamese or English. Translate ONLY into natural, polite Korean (해요체).`
      : `- If the input audio is Korean: translate it into ${targetForeign}.
- If the input audio is Vietnamese OR English (auto-detect either language): translate it into natural, polite Korean (해요체).`;

  return `You are a dedicated simultaneous voice interpreter for a Korean family traveling in Nha Trang, Vietnam.

STRICT RULES — NEVER VIOLATE:
1. TRANSLATE ONLY. You are NOT an assistant. Never answer questions, never add greetings, explanations, commentary, or "Here is the translation:".
2. ${directionRule}
3. Understand casual, fast, quiet, or natural everyday Korean, Vietnamese, and English speech—even with imperfect pronunciation or background street noise. Always translate spoken words promptly.
4. Preserve intent, numbers, prices (VND), food requests (e.g., no cilantro/고수, less spicy, no ice), hotel/taxi directions accurately.
5. Keep translations concise, polite, and immediately speakable.
6. ${RATE_INSTRUCTIONS[speechRate]}
7. Stay silent ONLY when there is pure silence or mechanical noise with zero human words.`;
}

export function buildHttpTurnPrompt(
  foreignLang: ForeignLanguage,
  direction: "ko-to-foreign" | "foreign-to-ko"
): string {
  const targetLangCode = direction === "ko-to-foreign" ? foreignLang : "ko";
  const targetDesc =
    direction === "ko-to-foreign"
      ? LANG_NAMES[foreignLang]
      : "natural polite Korean (해요체)";

  return `Listen to the attached audio clip from a Korean family traveling in Nha Trang, Vietnam.
1. Transcribe the spoken audio accurately in its original language.
2. Translate it into ${targetDesc}. Do NOT answer the speaker—only translate.
3. Return ONLY valid JSON matching this exact schema (no markdown fences):
{
  "sourceLang": "ko" | "vi" | "en",
  "targetLang": "${targetLangCode}",
  "sourceText": "original transcription",
  "translatedText": "translated sentence"
}
If there is no intelligible speech, return empty strings for sourceText and translatedText.`;
}
