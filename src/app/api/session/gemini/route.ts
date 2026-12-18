import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { consumeDailySessionQuota, isAuthenticated } from "@/lib/auth";

export async function POST() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Gemini API 키가 설정되지 않았습니다. OpenAI 엔진을 선택하거나 .env.local을 확인해 주세요." },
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
    return NextResponse.json(
      { error: "Gemini 임시 토큰 발급 중 오류가 발생했습니다.", detail: message },
      { status: 500 }
    );
  }
}
