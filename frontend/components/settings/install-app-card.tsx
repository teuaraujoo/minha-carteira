"use client";

import toast from "react-hot-toast";
import {
  CheckCircle2,
  Download,
  Info,
  Loader2,
  PlusSquare,
  Share,
  Smartphone,
} from "lucide-react";
import { usePwaInstall } from "@/components/pwa/pwa-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function InstallAppCard() {
  const {
    isInstalled,
    canPromptInstall,
    isIosSafari,
    isInstalling,
    promptInstall,
  } = usePwaInstall();

  const handleInstall = async () => {
    const outcome = await promptInstall();
    if (outcome === "accepted") {
      toast.success(
        "Instalação iniciada! Em instantes o Minha Carteira aparecerá nos seus aplicativos.",
      );
      return;
    }
    if (outcome === "dismissed") {
      toast("Instalação cancelada. Você pode instalar quando quiser.");
      return;
    }
    toast("Use o menu do navegador para instalar o aplicativo.");
  };

  return (
    <Card size="sm">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="size-5 text-primary" aria-hidden="true" />
            Instalar aplicativo
          </CardTitle>
          {isInstalled ? (
            <Badge
              variant="outline"
              className="gap-1.5 border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
            >
              <span
                className="size-1.5 rounded-full bg-emerald-500"
                aria-hidden="true"
              />
              Instalado
            </Badge>
          ) : null}
        </div>
        <CardDescription>
          Acesse o Minha Carteira direto da tela inicial ou barra de aplicativos, em janela dedicada.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {isInstalled ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200">
            <CheckCircle2
              className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <p>Aplicativo instalado neste dispositivo.</p>
          </div>
        ) : canPromptInstall ? (
          <div className="space-y-2.5">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Seu navegador suporta instalação direta com ícone na tela inicial e abertura sem barra de endereço.
            </p>
            <Button
              type="button"
              onClick={() => void handleInstall()}
              disabled={isInstalling}
              className="w-full cursor-pointer gap-2 sm:w-auto"
            >
              {isInstalling ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Instalando...
                </>
              ) : (
                <>
                  <Download className="size-4" aria-hidden="true" />
                  Instalar Minha Carteira
                </>
              )}
            </Button>
          </div>
        ) : isIosSafari ? (
          <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
            <p className="font-medium text-foreground">
              Como instalar no iPhone ou iPad (Safari):
            </p>
            <ol className="space-y-1.5">
              <li className="flex items-start gap-2">
                <Share className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <PlusSquare className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span>
                  2. Escolha <strong>&ldquo;Adicionar à Tela de Início&rdquo;</strong> e confirme.
                </span>
              </li>
            </ol>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p>
              Para instalar, abra o menu do seu navegador (ou clique no ícone de instalação na barra de endereços) e selecione{" "}
              <strong className="text-foreground">Instalar aplicativo</strong> ou{" "}
              <strong className="text-foreground">Adicionar à tela inicial</strong>.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
