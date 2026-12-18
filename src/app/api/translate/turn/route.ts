import { NextResponse } from "next/server";
import { GoogleGenAI, Modality } from "@google/genai";
import { isAuthenticated, resolveGeminiKey, resolveOpenAIKey } from "@/lib/auth";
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

async function handleWithGemini(params: {
  apiKey: string;
  audioFile: Blob;
  foreignLang: ForeignLanguage;
  direction: "ko-to-foreign" | "foreign-to-ko";
  speechRate: SpeechRate;
}) {
  const arrayBuf = await params.audioFile.arrayBuffer();
  const base64Audio = Buffer.from(arrayBuf).toString("base64");
  const mimeType = params.audioFile.type || "audio/mp4";

  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const candidateTurnModels = Array.from(
    new Set([
      process.env.GEMINI_TURN_MODEL?.trim() || "gemini-2.5-flash",
      "gemini-2.5-flash",
      "gemini-3.8-flash",
    ])
  );

  let translateResp = null;
  let lastErr: unknown = null;
  for (const turnModel of candidateTurnModels) {
    try {
      translateResp = await ai.models.generateContent({
        model: turnModel,
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { data: base64Audio, mimeType } },
              { text: buildHttpTurnPrompt(params.foreignLang, params.direction) },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      });
      break;
    } catch (e) {
      lastErr = e;
    }
  }
  if (!translateResp) {
    throw lastErr instanceof Error ? lastErr : new Error("Gemini 번역 모델 호출 실패");
  }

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
    return { empty: true, sourceText, translatedText: "" };
  }

  let audioBase64: string | null = null;
  try {
    const ttsAi = new GoogleGenAI({
      apiKey: params.apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });
    const candidateTtsModels = Array.from(
      new Set([
        process.env.GEMINI_TTS_MODEL?.trim() || "gemini-2.5-flash-preview-tts",
        "gemini-2.5-flash-preview-tts",
        "gemini-3.8-flash-lite-tts",
      ])
    );

    for (const ttsModel of candidateTtsModels) {
      try {
        const ttsResp = await ttsAi.models.generateContent({
          model: ttsModel,
          contents: translatedText,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Kore" },
              },
            },
          },
        });

        const audioPart = ttsResp.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
        if (audioPart?.inlineData?.data) {
          const pcmBytes = Buffer.from(audioPart.inlineData.data, "base64");
          const wavBytes = pcm16ToWavBuffer(new Uint8Array(pcmBytes), 24000, 1);
          audioBase64 = Buffer.from(wavBytes).toString("base64");
          break;
        }
      } catch {
        // Try next TTS model
      }
    }
  } catch {
    audioBase64 = null;
  }

  return {
    empty: false,
    sourceLang:
      parsed.sourceLang || (params.direction === "ko-to-foreign" ? "ko" : params.foreignLang),
    targetLang:
      parsed.targetLang || (params.direction === "ko-to-foreign" ? params.foreignLang : "ko"),
    sourceText,
    translatedText,
    audioBase64,
    audioMimeType: audioBase64 ? "audio/wav" : null,
  };
}

/**
 * OpenAI single-key fallback for weak-network HTTP turns
 * (Uses gpt-4o-mini-transcribe + gpt-4o-mini; avoids retired /v1/audio/speech so client plays via Web Speech API)
 */
async function handleWithOpenAI(params: {
  apiKey: string;
  audioFile: Blob;
  foreignLang: ForeignLanguage;
  direction: "ko-to-foreign" | "foreign-to-ko";
}) {
  const sttForm = new FormData();
  const ext = params.audioFile.type.includes("webm") ? "webm" : "mp4";
  sttForm.append("file", params.audioFile, `turn.${ext}`);
  sttForm.append("model", "gpt-4o-mini-transcribe");

  const sttRes = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${params.apiKey}` },
    body: sttForm,
  });

  if (!sttRes.ok) {
    throw new Error("OpenAI 음성 인식에 실패했습니다.");
  }

  const sttJson = (await sttRes.json()) as { text?: string };
  const sourceText = (sttJson.text || "").trim();
  if (!sourceText) {
    return { empty: true, sourceText: "", translatedText: "" };
  }

  const targetLangCode = params.direction === "ko-to-foreign" ? params.foreignLang : "ko";
  const targetLangName =
    targetLangCode === "vi"
      ? "natural polite Vietnamese (for Nha Trang travel)"
      : targetLangCode === "en"
      ? "clear polite English"
      : "natural polite Korean (해요체)";

  const chatRes = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `Translate the user's spoken phrase into ${targetLangName}. Output ONLY JSON: {"sourceLang":"ko"|"vi"|"en","targetLang":"${targetLangCode}","translatedText":"..."}. Never answer the phrase.`,
        },
        { role: "user", content: sourceText },
      ],
    }),
  });

  if (!chatRes.ok) {
    throw new Error("OpenAI 번역 요청에 실패했습니다.");
  }

  const chatJson = (await chatRes.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = chatJson.choices?.[0]?.message?.content || "{}";
  const parsed = JSON.parse(content) as TurnResultJson;
  const translatedText = (parsed.translatedText || "").trim();

  if (!translatedText) {
    return { empty: true, sourceText, translatedText: "" };
  }

  return {
    empty: false,
    sourceLang:
      parsed.sourceLang || (params.direction === "ko-to-foreign" ? "ko" : params.foreignLang),
    targetLang: targetLangCode,
    sourceText,
    translatedText,
    audioBase64: null,
    audioMimeType: null,
  };
}

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
  }

  const geminiKey = resolveGeminiKey();
  const openaiKey = resolveOpenAIKey(req);
  if (!geminiKey && !openaiKey) {
    return NextResponse.json(
      { error: "API 키가 입력되지 않았어요. 🔑 키 설정에서 Gemini 또는 OpenAI 키를 입력해 주세요." },
      { status: 400 }
    );
  }

  try {
    const formData = await req.formData();
    const audioFile = formData.get("audio");
    const preferred = formData.get("provider");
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

    // Use preferred engine if its key exists, otherwise fall back to whichever key is configured
    const useOpenAI = (preferred === "openai" && Boolean(openaiKey)) || !geminiKey;

    const result = useOpenAI
      ? await handleWithOpenAI({ apiKey: openaiKey, audioFile, foreignLang, direction })
      : await handleWithGemini({
          apiKey: geminiKey,
          audioFile,
          foreignLang,
          direction,
          speechRate,
        });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "번역 처리 중 오류가 발생했습니다.", detail: message },
      { status: 500 }
    );
  }
}
