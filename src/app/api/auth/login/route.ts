import { NextResponse } from "next/server";
import {
  createSessionToken,
  getAvailableProviders,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_OPTIONS,
  verifyPin,
} from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { pin?: string };
    const pin = typeof body.pin === "string" ? body.pin : "";

    if (!pin || !verifyPin(pin)) {
      return NextResponse.json(
        { error: "비밀번호가 맞지 않아요. 다시 입력해 주세요." },
        { status: 401 }
      );
    }

    const token = createSessionToken();
    const res = NextResponse.json({
      ok: true,
      availableProviders: getAvailableProviders(),
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, SESSION_COOKIE_OPTIONS);
    return res;
  } catch {
    return NextResponse.json({ error: "로그인 처리 중 오류가 발생했습니다." }, { status: 400 });
  }
}
