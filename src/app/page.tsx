import { Suspense } from "react";
import { getAvailableProviders, isAuthenticated } from "@/lib/auth";
import { TranslatorApp } from "@/components/TranslatorApp";

async function AuthenticatedApp() {
  const authenticated = await isAuthenticated();
  const availableProviders = getAvailableProviders();

  return (
    <TranslatorApp
      initialAuthenticated={authenticated}
      initialAvailableProviders={availableProviders}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="h-dvh flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)] text-lg font-bold">
          불러오는 중...
        </div>
      }
    >
      <AuthenticatedApp />
    </Suspense>
  );
}
