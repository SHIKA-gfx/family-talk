import { NextResponse } from "next/server";
import { getAvailableProviders, isAuthenticated } from "@/lib/auth";

export async function GET() {
  const authenticated = await isAuthenticated();
  return NextResponse.json({
    authenticated,
    availableProviders: authenticated ? getAvailableProviders() : undefined,
  });
}
