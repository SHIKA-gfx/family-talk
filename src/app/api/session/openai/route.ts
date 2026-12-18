import { NextResponse } from "next/server";
import { consumeDailySessionQuota, isAuthenticated, resolveOpenAIKey } from "@/lib/auth";
import {
  buildRealtimeInterpreterPrompt,
  type ForeignLanguage,
  type SpeechRate,
} from "@/lib/prompts";

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
  }

  const apiKey = resolveOpenAIKey(req);
  if (!apiKey) {
    return NextResponse.json(
      { error: "OpenAI API 키가 입력되지 않았어요. 상단 🔑 키 설정에서 입력해 주세요." },
      { status: 400 }
    );
  }

  const quota = consumeDailySessionQuota();
  if (!quota.allowed) {
    return NextResponse.json(
      { error: `오늘의 안전 사용 한도(${quota.limit}회)에 도달했습니다.` },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as {
      sdp?: string;
      foreignLang?: ForeignLanguage;
      mode?: "realtime" | "ptt";
      speechRate?: SpeechRate;
      quality?: "mini" | "hq";
      directionHint?: "ko-to-foreign" | "foreign-to-ko";
    };

    if (!body.sdp) {
      return NextResponse.json({ error: "SDP offer가 비어 있습니다." }, { status: 400 });
    }

    const foreignLang: ForeignLanguage = body.foreignLang === "en" ? "en" : "vi";
    const mode = body.mode === "ptt" ? "ptt" : "realtime";
    const speechRate: SpeechRate =
      body.speechRate === "slow" || body.speechRate === "fast" ? body.speechRate : "normal";

    const model =
      body.quality === "hq"
        ? process.env.OPENAI_REALTIME_HQ_MODEL || "gpt-realtime-2.1"
        : process.env.OPENAI_REALTIME_MODEL || "gpt-realtime-2.1-mini";

    const sessionConfig = {
      type: "realtime",
      model,
      instructions: buildRealtimeInterpreterPrompt(foreignLang, speechRate, body.directionHint),
      audio: {
        input: {
          transcription: { model: "gpt-4o-mini-transcribe" },
          turn_detection:
            mode === "realtime"
              ? {
                  type: "server_vad",
                  threshold: 0.55,
                  prefix_padding_ms: 300,
                  silence_duration_ms: 650,
                  create_response: true,
                }
              : null,
        },
        output: {
          voice: "marin",
        },
      },
    };

    const formData = new FormData();
    formData.set("sdp", body.sdp);
    formData.set("session", JSON.stringify(sessionConfig));

    const openaiRes = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
    });

    if (!openaiRes.ok) {
      const detail = await openaiRes.text();
      return NextResponse.json(
        {
          error:
            openaiRes.status === 401
              ? "OpenAI API 키가 올바르지 않거나 크레딧이 부족합니다."
              : "OpenAI 실시간 연결에 실패했습니다.",
          detail: detail.slice(0, 300),
        },
        { status: openaiRes.status }
      );
    }

    const sdpAnswer = await openaiRes.text();
    return NextResponse.json({
      sdpAnswer,
      model,
      remainingQuota: quota.remaining,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "OpenAI 세션 생성 중 오류가 발생했습니다.", detail: message },
      { status: 500 }
    );
  }
}
