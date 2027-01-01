"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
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

function findVisibleTargetRect(targetId: string): SpotlightRect | null {
  const candidates = document.querySelectorAll<HTMLElement>(
    `[data-onboarding-target="${targetId}"]`,
  );
  for (const element of candidates) {
    const rect = element.getBoundingClientRect();
    const visible =
      rect.width > 0 &&
      rect.height > 0 &&
      rect.right > 0 &&
      rect.left < window.innerWidth &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight;
    if (visible) {
      return {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      };
    }
  }
  return null;
}

export function OnboardingSpotlightTour({
  open,
  stepIndex,
  onStepChange,
  onClose,
}: OnboardingSpotlightTourProps) {
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [isDesktopViewport, setIsDesktopViewport] = useState(false);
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
      setIsDesktopViewport(window.innerWidth >= 768);
      // Busca o primeiro alvo visível; no mobile, o menu "Mais" abre automaticamente para expor Recorrências e Metas.
      const directRect = findVisibleTargetRect(currentStep.targetId);
      if (directRect) {
        setTargetRect(directRect);
        return;
      }
      if (
        currentStep.targetId === "nav-recurring" ||
        currentStep.targetId === "nav-goals"
      ) {
        setTargetRect(findVisibleTargetRect("nav-more"));
        return;
      }
      setTargetRect(null);
    };

    const frameId = window.requestAnimationFrame(measure);
    // Re-mede após a animação spring do popover "Mais" (~260ms) para enquadrar o item com precisão.
    const settleTimerId = window.setTimeout(measure, 180);
    const finalSettleTimerId = window.setTimeout(measure, 360);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(settleTimerId);
      window.clearTimeout(finalSettleTimerId);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, currentStep.targetId, onClose]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  const isMobileMorePopoverStep =
    !isDesktopViewport &&
    (currentStep.targetId === "nav-recurring" ||
      currentStep.targetId === "nav-goals");

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tour guiado do Minha Carteira"
      className="fixed inset-0 z-50"
    >
      {/* Backdrop clicável: transparente quando há spotlight para manter o alvo 100% nítido */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={cn(
          "fixed inset-0",
          targetRect ? "bg-transparent" : "bg-slate-950/60 backdrop-blur-[1px]",
        )}
      />

      {/* Recorte luminoso do alvo visível (sidebar no desktop ou barra/menu "Mais" no mobile) */}
      {targetRect ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed rounded-2xl border-2 border-[#00C7C4] bg-transparent shadow-[0_0_0_9999px_rgba(2,6,23,0.58)] transition-all duration-200"
          style={{
            top: Math.max(4, targetRect.top - 4),
            left: Math.max(4, targetRect.left - 4),
            width: targetRect.width + 8,
            height: targetRect.height + 8,
          }}
        />
      ) : null}

      {/* Card flutuante: ao lado do alvo no desktop; no mobile fica no topo quando o menu "Mais" abre e acima da barra inferior nos demais passos */}
      <div
        className={cn(
          "fixed z-10 w-[calc(100vw-2rem)] max-w-md rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-2xl sm:p-5",
          isDesktopViewport && targetRect
            ? ""
            : isMobileMorePopoverStep
              ? "inset-x-4 top-[calc(4.75rem+env(safe-area-inset-top,0px))] mx-auto"
              : "inset-x-4 bottom-[calc(6.25rem+env(safe-area-inset-bottom,0px))] mx-auto md:bottom-6",
        )}
        style={
          isDesktopViewport && targetRect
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
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="cursor-pointer px-2 text-muted-foreground"
            >
              Pular
            </Button>
            <Link
              href={currentStep.routeHref}
              onClick={onClose}
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "cursor-pointer px-2 text-primary",
              )}
            >
              Abrir tela
            </Link>
          </div>

          <div className="flex items-center gap-1.5">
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
              {isLast ? "Concluir" : "Próximo"}
              {!isLast ? <ArrowRight className="size-3.5" aria-hidden="true" /> : null}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
