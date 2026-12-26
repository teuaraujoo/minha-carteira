"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Compass, X } from "lucide-react";

import { ONBOARDING_TOUR_STEPS } from "@/components/onboarding/onboarding-catalog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface OnboardingSpotlightTourProps {
  open: boolean;
  stepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onClose: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function OnboardingSpotlightTour({
  open,
  stepIndex,
  onStepChange,
  onClose,
}: OnboardingSpotlightTourProps) {
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const currentStep = ONBOARDING_TOUR_STEPS[stepIndex] ?? ONBOARDING_TOUR_STEPS[0]!;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= ONBOARDING_TOUR_STEPS.length - 1;

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const measure = () => {
      const element = document.querySelector<HTMLElement>(
        `[data-onboarding-target="${currentStep.targetId}"]`,
      );
      if (!element) {
        setTargetRect(null);
        return;
      }
      const rect = element.getBoundingClientRect();
      const visible =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.right > 0 &&
        rect.left < window.innerWidth &&
        rect.bottom > 0 &&
        rect.top < window.innerHeight;
      setTargetRect(
        visible
          ? {
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
            }
          : null,
      );
    };

    const frameId = window.requestAnimationFrame(measure);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, currentStep.targetId, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tour guiado do Minha Carteira"
      className="fixed inset-0 z-50"
    >
      {/* Backdrop clicável para dispensar */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
      />

      {/* Destaque visual do alvo quando visível (desktop/tablet) */}
      {targetRect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-xl border-2 border-[#00C7C4] bg-transparent shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] transition-all duration-200"
          style={{
            top: Math.max(4, targetRect.top - 4),
            left: Math.max(4, targetRect.left - 4),
            width: targetRect.width + 8,
            height: targetRect.height + 8,
          }}
        />
      ) : null}

      {/* Card flutuante responsivo (desktop perto do alvo, mobile ancorado embaixo) */}
      <div
        className={cn(
          "fixed z-10 max-w-md rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-2xl sm:p-5",
          targetRect
            ? "left-1/2 bottom-4 w-[calc(100vw-2rem)] -translate-x-1/2 md:translate-x-0"
            : "inset-x-4 bottom-4 mx-auto",
        )}
        style={
          targetRect && typeof window !== "undefined" && window.innerWidth >= 768
            ? {
                top: Math.min(
                  Math.max(16, targetRect.top),
                  Math.max(16, window.innerHeight - 250),
                ),
                left: Math.min(
                  targetRect.left + targetRect.width + 16,
                  Math.max(16, window.innerWidth - 420),
                ),
                bottom: "auto",
              }
            : undefined
        }
      >
        <div className="flex items-start justify-between gap-2">
          <Badge variant="outline" className="gap-1.5 border-primary/35 text-primary">
            <Compass className="size-3" aria-hidden="true" />
            Passo {stepIndex + 1} de {ONBOARDING_TOUR_STEPS.length}
          </Badge>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            aria-label="Fechar tour"
            className="-mt-1 -mr-1 cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <h3 className="mt-2.5 text-base font-semibold text-foreground">
          {currentStep.title}
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {currentStep.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="cursor-pointer text-muted-foreground"
            >
              Pular tour
            </Button>
            <Link
              href={currentStep.routeHref}
              onClick={onClose}
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "cursor-pointer text-primary",
              )}
            >
              Abrir tela
            </Link>
          </div>

          <div className="flex items-center gap-2">
            {!isFirst ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onStepChange(stepIndex - 1)}
                className="cursor-pointer"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Anterior
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (isLast) {
                  onClose();
                  return;
                }
                onStepChange(stepIndex + 1);
              }}
              className="cursor-pointer"
            >
              {isLast ? "Concluir tour" : "Próximo"}
              {!isLast ? <ArrowRight className="size-3.5" aria-hidden="true" /> : null}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
