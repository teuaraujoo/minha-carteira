import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { OnboardingProvider } from "@/components/onboarding/onboarding-provider";

export default function AuthenticatedAppLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <AppShell>
      <OnboardingProvider>{children}</OnboardingProvider>
    </AppShell>
  );
}
