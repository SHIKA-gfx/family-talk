import { NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";

export async function POST(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "인증이 필요합니다." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { provider?: "gemini" | "openai"; apiKey?: string };
    const apiKey = (body.apiKey || "").trim();
    if (!apiKey) {
      return NextResponse.json({ ok: false, error: "API 키를 입력해 주세요." }, { status: 400 });
    }

    if (body.provider === "gemini") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=${encodeURIComponent(apiKey)}`
      );
      if (res.ok) {
        return NextResponse.json({ ok: true, message: "Gemini API 키가 정상 확인되었어요!" });
      }
      return NextResponse.json(
        { ok: false, error: "Gemini 키가 유효하지 않아요. AI Studio에서 다시 복사해 주세요." },
        { status: 401 }
      );
    }

    if (body.provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (res.ok) {
        return NextResponse.json({ ok: true, message: "OpenAI API 키가 정상 확인되었어요!" });
      }
      return NextResponse.json(
        { ok: false, error: "OpenAI 키가 유효하지 않아요. Platform에서 다시 복사해 주세요." },
        { status: 401 }
      );
    }

    return NextResponse.json({ ok: false, error: "지원하지 않는 엔진입니다." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { ok: false, error: "키 확인 중 네트워크 오류가 발생했어요." },
      { status: 500 }
    );
  }
}
