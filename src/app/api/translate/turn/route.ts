import { NextResponse } from "next/server";
import { GoogleGenAI, Modality } from "@google/genai";
import { isAuthenticated } from "@/lib/auth";
import {
  buildHttpTurnPrompt,
  type ForeignLanguage,
  type SpeechRate,
} from "@/lib/prompts";
import { pcm16ToWavBuffer } from "@/lib/audio/wav";

interface TurnResultJson {
  sourceLang?: "ko" | "vi" | "en";
  targetLang?: "ko" | "vi" | "en";
  sourceText?: string;
  translatedText?: string;
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "약전파 HTTP 안전 모드는 Gemini API 키가 필요합니다." },
      { status: 503 }
    );
  }

  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio");
    const foreignLang: ForeignLanguage = formData.get("foreignLang") === "en" ? "en" : "vi";
    const direction =
      formData.get("direction") === "foreign-to-ko" ? "foreign-to-ko" : "ko-to-foreign";
    const speechRate: SpeechRate =
      formData.get("speechRate") === "slow" || formData.get("speechRate") === "fast"
        ? (formData.get("speechRate") as SpeechRate)
        : "normal";

    if (!(audioFile instanceof Blob) || audioFile.size === 0) {
      return NextResponse.json({ error: "녹음된 음성이 비어 있습니다." }, { status: 400 });
    }

    const arrayBuf = await audioFile.arrayBuffer();
    const base64Audio = Buffer.from(arrayBuf).toString("base64");
    const mimeType = audioFile.type || "audio/mp4";

    const ai = new GoogleGenAI({ apiKey });
    const turnModel = process.env.GEMINI_TURN_MODEL || "gemini-3.8-flash";

    const translateResp = await ai.models.generateContent({
      model: turnModel,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { data: base64Audio, mimeType } },
            { text: buildHttpTurnPrompt(foreignLang, direction) },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const rawText = translateResp.text?.trim() || "{}";
    let parsed: TurnResultJson = {};
    try {
      parsed = JSON.parse(rawText) as TurnResultJson;
    } catch {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (match) parsed = JSON.parse(match[0]) as TurnResultJson;
    }

    const sourceText = (parsed.sourceText || "").trim();
    const translatedText = (parsed.translatedText || "").trim();

    if (!translatedText) {
      return NextResponse.json({
        empty: true,
        sourceText,
        translatedText: "",
      });
    }

    // Generate TTS audio using Gemini native TTS (falls back gracefully to client Web Speech API)
    let audioBase64: string | null = null;
    try {
      const ttsAi = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: "v1beta" },
      });
      const ttsModel = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
      const ratePrefix =
        speechRate === "slow"
          ? "Read slowly and very clearly: "
          : speechRate === "fast"
          ? "Read briskly and clearly: "
          : "Read naturally and clearly: ";

      const ttsResp = await ttsAi.models.generateContent({
        model: ttsModel,
        contents: `${ratePrefix}${translatedText}`,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: "Kore",
              },
            },
          },
        },
      });

      const audioPart = ttsResp.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data
      );
      if (audioPart?.inlineData?.data) {
        const pcmBytes = Buffer.from(audioPart.inlineData.data, "base64");
        const wavBytes = pcm16ToWavBuffer(new Uint8Array(pcmBytes), 24000, 1);
        audioBase64 = Buffer.from(wavBytes).toString("base64");
      }
    } catch {
      // Text translation still succeeds; client falls back to speechSynthesis
      audioBase64 = null;
    }

    return NextResponse.json({
      empty: false,
      sourceLang: parsed.sourceLang || (direction === "ko-to-foreign" ? "ko" : foreignLang),
      targetLang: parsed.targetLang || (direction === "ko-to-foreign" ? foreignLang : "ko"),
      sourceText,
      translatedText,
      audioBase64,
      audioMimeType: audioBase64 ? "audio/wav" : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "번역 처리 중 오류가 발생했습니다.", detail: message },
      { status: 500 }
    );
  }
}
