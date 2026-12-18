import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { consumeDailySessionQuota, isAuthenticated, resolveGeminiKey } from "@/lib/auth";

export async function POST() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
  }

  const apiKey = resolveGeminiKey();
  if (!apiKey) {
    return NextResponse.json(
      { error: "서버 환경변수(GEMINI_API_KEY)가 설정되지 않았습니다. Vercel 환경변수 또는 .env.local을 확인해 주세요." },
      { status: 503 }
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
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1alpha" },
    });

    const now = Date.now();
    const expireTime = new Date(now + 10 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();

    const tokenRes = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
    });

    if (!tokenRes.name) {
      return NextResponse.json(
        { error: "Gemini 임시 토큰을 받지 못했습니다." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      token: tokenRes.name,
      model: process.env.GEMINI_LIVE_MODEL || "gemini-4-live",
      remainingQuota: quota.remaining,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    const isKeyInvalid = message.includes("API_KEY_INVALID") || message.includes("401") || message.includes("403");
    return NextResponse.json(
      {
        error: isKeyInvalid
          ? "Gemini API 키가 올바르지 않거나 권한이 없습니다."
          : "Gemini 임시 토큰 발급 중 오류가 발생했습니다.",
        detail: message,
      },
      { status: isKeyInvalid ? 401 : 500 }
    );
  }
}
