import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { consumeDailySessionQuota, isAuthenticated, resolveGeminiKey } from "@/lib/auth";

interface ListedModel {
  name?: string;
  supportedGenerationMethods?: string[];
}

const FALLBACK_LIVE_MODELS = [
  "gemini-2.5-flash-native-audio-preview-12-2025",
  "gemini-3.1-flash-live-preview",
  "gemini-2.5-flash-native-audio-preview-09-2025",
];

function scoreLiveModel(id: string): number {
  const lower = id.toLowerCase();
  if (lower.includes("translate")) return 10;
  if (lower.includes("3.1") && lower.includes("live")) return 115;
  if (lower.includes("2.5") && lower.includes("native-audio") && lower.includes("12-2025")) return 110;
  if (lower.includes("2.5") && lower.includes("native-audio")) return 105;
  if (lower.includes("gemini-4-live")) return 95;
  if (lower.includes("gemini-live-1") && !lower.includes("duplex")) return 92;
  if (lower.includes("native-audio")) return 90;
  if (lower.includes("live")) return 85;
  return 50;
}

async function discoverBidiModels(apiKey: string): Promise<string[]> {
  const seen = new Set<string>();
  const discovered: string[] = [];

  for (const version of ["v1beta", "v1alpha"] as const) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/${version}/models?pageSize=100&key=${encodeURIComponent(apiKey)}`,
        { cache: "no-store" }
      );
      if (!res.ok) continue;
      const json = (await res.json()) as { models?: ListedModel[] };
      for (const m of json.models || []) {
        const methods = m.supportedGenerationMethods || [];
        if (!methods.includes("bidiGenerateContent")) continue;
        const id = (m.name || "").replace(/^models\//, "").trim();
        if (!id || seen.has(id)) continue;
        seen.add(id);
        discovered.push(id);
      }
    } catch {
      // Ignore discovery error
    }
  }

  discovered.sort((a, b) => scoreLiveModel(b) - scoreLiveModel(a));

  const envPreferred = process.env.GEMINI_LIVE_MODEL?.trim();
  const ordered: string[] = [];

  if (envPreferred && (discovered.length === 0 || discovered.includes(envPreferred))) {
    ordered.push(envPreferred);
  }

  for (const id of discovered) {
    if (!ordered.includes(id)) ordered.push(id);
  }

  if (ordered.length === 0) {
    return FALLBACK_LIVE_MODELS;
  }

  return ordered.slice(0, 4);
}

async function mintEphemeralToken(
  apiKey: string,
  version: "v1beta" | "v1alpha",
  uses: number
): Promise<string> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: version },
  });

  const now = Date.now();
  const expireTime = new Date(now + 10 * 60 * 1000).toISOString();
  const newSessionExpireTime = new Date(now + 3 * 60 * 1000).toISOString();

  const tokenRes = await ai.authTokens.create({
    config: {
      uses,
      expireTime,
      newSessionExpireTime,
      httpOptions: { apiVersion: version },
    },
  });

  if (!tokenRes.name) {
    throw new Error(`No token returned from ${version}`);
  }
  return tokenRes.name;
}

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
  }
  const apiKey = resolveGeminiKey();
  if (!apiKey) {
    return NextResponse.json({ error: "GEMINI_API_KEY가 설정되지 않았습니다." }, { status: 503 });
  }
  const models = await discoverBidiModels(apiKey);
  return NextResponse.json({ models });
}

export async function POST() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
  }

  const apiKey = resolveGeminiKey();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "서버 환경변수(GEMINI_API_KEY)가 설정되지 않았습니다. Vercel 환경변수 또는 .env.local을 확인해 주세요.",
      },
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
    const candidateModels = await discoverBidiModels(apiKey);

    // Prefer v1beta first (matches 2026 native-audio / 3.1-live spec), fall back to v1alpha if needed
    let token = "";
    let apiVersion: "v1beta" | "v1alpha" = "v1beta";
    try {
      token = await mintEphemeralToken(apiKey, "v1beta", 5);
      apiVersion = "v1beta";
    } catch {
      token = await mintEphemeralToken(apiKey, "v1alpha", 5);
      apiVersion = "v1alpha";
    }

    return NextResponse.json({
      token,
      apiVersion,
      model: candidateModels[0],
      candidateModels,
      remainingQuota: quota.remaining,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    const isKeyInvalid =
      message.includes("API_KEY_INVALID") || message.includes("401") || message.includes("403");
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
