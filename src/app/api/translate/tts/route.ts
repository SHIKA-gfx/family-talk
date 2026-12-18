import { NextResponse } from "next/server";
import { GoogleGenAI, Modality } from "@google/genai";
import { isAuthenticated } from "@/lib/auth";
import { pcm16ToWavBuffer } from "@/lib/audio/wav";
import type { SpeechRate } from "@/lib/prompts";

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: "TTS fallback required" }, { status: 503 });
  }

  try {
    const body = (await req.json()) as { text?: string; speechRate?: SpeechRate };
    const text = (body.text || "").trim();
    if (!text) {
      return NextResponse.json({ error: "읽을 문장이 비어 있습니다." }, { status: 400 });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });
    const ttsModel = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-lite-tts";
    const ratePrefix =
      body.speechRate === "slow"
        ? "Read slowly and very clearly: "
        : body.speechRate === "fast"
        ? "Read briskly and clearly: "
        : "Read naturally and clearly: ";

    const ttsResp = await ai.models.generateContent({
      model: ttsModel,
      contents: `${ratePrefix}${text}`,
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Kore" },
          },
        },
      },
    });

    const audioPart = ttsResp.candidates?.[0]?.content?.parts?.find(
      (p) => p.inlineData?.data
    );
    if (!audioPart?.inlineData?.data) {
      return NextResponse.json({ error: "음성 데이터가 생성되지 않았습니다." }, { status: 502 });
    }

    const pcmBytes = Buffer.from(audioPart.inlineData.data, "base64");
    const wavBytes = pcm16ToWavBuffer(new Uint8Array(pcmBytes), 24000, 1);

    return new NextResponse(Buffer.from(wavBytes), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: "음성 재생 오류", detail: message }, { status: 500 });
  }
}
