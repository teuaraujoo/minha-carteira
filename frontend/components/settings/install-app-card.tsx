"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Download,
  MoreVertical,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function InstallAppCard() {
  const {
    isInstalled,
    canPromptInstall,
    isIosDevice,
    isInstalling,
    promptInstall,
  } = usePwaInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  const handleInstallClick = async () => {
    if (!canPromptInstall) {
      setGuideOpen(true);
      return;
    }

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

    setGuideOpen(true);
  };

  return (
    <>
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
          ) : (
            <Button
              type="button"
              loading={isInstalling}
              loadingText="Instalando..."
              onClick={() => void handleInstallClick()}
              className="w-full cursor-pointer gap-2 sm:w-auto"
            >
              <Download className="size-4" aria-hidden="true" />
              Instalar Minha Carteira
            </Button>
          )}
        </CardContent>
      </Card>

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="size-5 text-primary" aria-hidden="true" />
              Instalar o Minha Carteira
            </DialogTitle>
            <DialogDescription>
              {isIosDevice
                ? "No iPhone e iPad, a instalação de aplicativos web é feita diretamente pelo menu de compartilhamento do navegador."
                : "Seu navegador não liberou o instalador automático nesta sessão. Siga os passos abaixo para instalar em segundos."}
            </DialogDescription>
          </DialogHeader>

          {isIosDevice ? (
            <ol className="space-y-3 text-sm text-foreground">
              <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/35 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Share className="size-4" aria-hidden="true" />
                </span>
                <div className="space-y-0.5">
                  <p className="font-medium">1. Toque em Compartilhar</p>
                  <p className="text-xs text-muted-foreground">
                    Abra o ícone de compartilhamento na barra inferior ou superior do Safari/navegador.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/35 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <PlusSquare className="size-4" aria-hidden="true" />
                </span>
                <div className="space-y-0.5">
                  <p className="font-medium">2. Adicionar à Tela de Início</p>
                  <p className="text-xs text-muted-foreground">
                    Role as opções, selecione{" "}
                    <strong className="text-foreground">Adicionar à Tela de Início</strong> e confirme tocando em{" "}
                    <strong className="text-foreground">Adicionar</strong>.
                  </p>
                </div>
              </li>
            </ol>
          ) : (
            <ol className="space-y-3 text-sm text-foreground">
              <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/35 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <MoreVertical className="size-4" aria-hidden="true" />
                </span>
                <div className="space-y-0.5">
                  <p className="font-medium">1. Abra o menu do navegador</p>
                  <p className="text-xs text-muted-foreground">
                    Clique no ícone de instalação na barra de endereços ou abra o menu principal do navegador.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-xl border border-border bg-muted/35 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Download className="size-4" aria-hidden="true" />
                </span>
                <div className="space-y-0.5">
                  <p className="font-medium">2. Selecione Instalar aplicativo</p>
                  <p className="text-xs text-muted-foreground">
                    Escolha <strong className="text-foreground">Instalar aplicativo</strong> ou{" "}
                    <strong className="text-foreground">Adicionar à tela inicial</strong>. Se o app já estiver instalado, abra-o diretamente pela tela inicial.
                  </p>
                </div>
              </li>
            </ol>
          )}

          <DialogFooter>
            <Button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full cursor-pointer sm:w-auto"
            >
              Entendi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
