"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";

import {
  ONBOARDING_TOUR_STEPS,
  type OnboardingTourStep,
} from "@/components/onboarding/onboarding-catalog";
import { OnboardingSpotlightTour } from "@/components/onboarding/onboarding-spotlight-tour";
import { OnboardingWelcomeModal } from "@/components/onboarding/onboarding-welcome-modal";
import {
  useCurrentUserQuery,
  useOnboardingQuery,
} from "@/hooks/use-app-queries";
import { queryKeys } from "@/lib/query-keys";
import { onboardingService } from "@/services/onboarding.service";

interface OnboardingContextValue {
  startTour: () => void;
  openWelcomeModal: () => void;
  activeTourTargetId: OnboardingTourStep["targetId"] | null;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname === "/admin" || pathname?.startsWith("/admin/");
  const queryClient = useQueryClient();
  const { data: currentUser } = useCurrentUserQuery();
  const { data: onboarding } = useOnboardingQuery(!isAdminRoute);

  const [welcomeDismissedInSession, setWelcomeDismissedInSession] =
    useState(false);
  const [manualWelcomeOpen, setManualWelcomeOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(0);

  const welcomeOpen =
    !isAdminRoute &&
    (manualWelcomeOpen ||
      (Boolean(onboarding?.shouldShowWelcome) && !welcomeDismissedInSession));

  const startTour = useCallback(() => {
    setTourStepIndex(0);
    setTourOpen(true);
  }, []);

  const openWelcomeModal = useCallback(() => {
    setManualWelcomeOpen(true);
  }, []);

  const handleCloseWelcomeSession = useCallback(() => {
    setManualWelcomeOpen(false);
    setWelcomeDismissedInSession(true);
  }, []);

  const handleCloseTour = useCallback(() => {
    setTourOpen(false);
    void onboardingService
      .updateMyOnboarding({ markTourCompleted: true })
      .then((updated) => {
        queryClient.setQueryData(queryKeys.onboarding, updated);
      })
      .catch(() => {
        // Melhor esforço: não bloqueia o usuário se a marcação do tour falhar.
      });
  }, [queryClient]);

  const activeTourTargetId =
    !isAdminRoute && tourOpen
      ? (ONBOARDING_TOUR_STEPS[tourStepIndex]?.targetId ?? null)
      : null;

  return (
    <OnboardingContext.Provider
      value={{ startTour, openWelcomeModal, activeTourTargetId }}
    >
      {children}

      {!isAdminRoute && onboarding ? (
        <OnboardingWelcomeModal
          key={onboarding.welcomeCompletedAt ?? "pending-welcome"}
          open={welcomeOpen}
          userName={currentUser?.name}
          initialGoals={onboarding.primaryGoals}
          onCloseForSession={handleCloseWelcomeSession}
          onStartTour={startTour}
          onCompleted={(updated) => {
            queryClient.setQueryData(queryKeys.onboarding, updated);
          }}
        />
      ) : null}

      <OnboardingSpotlightTour
        open={!isAdminRoute && tourOpen}
        stepIndex={tourStepIndex}
        onStepChange={setTourStepIndex}
        onClose={handleCloseTour}
      />
    </OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingContextValue {
  const context = useContext(OnboardingContext);
  if (!context) {
    throw new Error(
      "useOnboarding deve ser utilizado dentro de OnboardingProvider.",
    );
  }
  return context;
}
