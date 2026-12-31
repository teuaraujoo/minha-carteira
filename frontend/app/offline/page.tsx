import type { Metadata } from "next";
import Image from "next/image";
import { WifiOff } from "lucide-react";
import { OfflineRetryButton } from "@/components/pwa/offline-retry-button";

export const metadata: Metadata = {
  title: "Sem conexão — Minha Carteira",
  description: "Você está sem conexão com a internet no momento.",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-8 text-foreground">
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-5 flex items-center justify-center">
          <Image
            src="/logo.png"
            alt="Minha Carteira"
            width={2048}
            height={768}
            unoptimized
            className="h-auto w-40 shrink-0 object-contain dark:hidden"
            priority
          />
          <Image
            src="/logo-white.png"
            alt="Minha Carteira"
            width={2048}
            height={768}
            unoptimized
            className="hidden h-auto w-40 shrink-0 object-contain dark:block"
            priority
          />
        </div>

        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <WifiOff className="size-6" aria-hidden="true" />
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Você está sem conexão
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Para proteger seus dados financeiros, o Minha Carteira precisa de conexão ativa com a internet para carregar contas, saldos e lançamentos.
        </p>

        <div className="mt-6 flex justify-center">
          <OfflineRetryButton />
        </div>
      </section>
    </main>
  );
}
