import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink, FileText, Mail, ShieldCheck } from "lucide-react";

import { LegalPageControls } from "@/components/legal/legal-page-controls";
import { cn } from "@/lib/utils";

export interface LegalSectionItem {
  id: string;
  label: string;
}

export interface LegalDocumentLayoutProps {
  activePage: "terms" | "privacy";
  badge: string;
  title: string;
  lead: ReactNode;
  updatedAt: string;
  responsibleLabel: string;
  sections: LegalSectionItem[];
  children: ReactNode;
}

const CONTACT_EMAIL = "empresarial.mateus25@gmail.com";
const OFFICIAL_URL = "https://minhacart.vercel.app/";
const GITHUB_URL = "https://github.com/teuaraujoo/minha-carteira";

/**
 * Estrutura editorial compartilhada pelas páginas públicas de Termos de Uso e Política de Privacidade.
 */
export function LegalDocumentLayout({
  activePage,
  badge,
  title,
  lead,
  updatedAt,
  responsibleLabel,
  sections,
  children,
}: LegalDocumentLayoutProps) {
  const isTerms = activePage === "terms";

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Cabeçalho fixo com marca, alternador entre documentos e controles */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            aria-label="Voltar ao Minha Carteira"
            className="flex shrink-0 items-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
          >
            <Image
              src="/logo.png"
              alt="Minha Carteira"
              width={2048}
              height={768}
              unoptimized
              className="h-auto w-28 shrink-0 object-contain sm:w-32 dark:hidden"
              priority
            />
            <Image
              src="/logo-white.png"
              alt="Minha Carteira"
              width={2048}
              height={768}
              unoptimized
              className="hidden h-auto w-28 shrink-0 object-contain sm:w-32 dark:block"
              priority
            />
          </Link>

          <nav
            aria-label="Documentos jurídicos"
            className="hidden items-center gap-1 rounded-full border border-border bg-card p-1 sm:flex"
          >
            <Link
              href="/terms"
              aria-current={isTerms ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                isTerms
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <FileText className="size-3.5" aria-hidden="true" />
              Termos de Uso
            </Link>
            <Link
              href="/privacy"
              aria-current={!isTerms ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
                !isTerms
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Política de Privacidade
            </Link>
          </nav>

          <LegalPageControls />
        </div>

        {/* Alternador compacto no mobile */}
        <div className="border-t border-border/60 px-4 py-2 sm:hidden">
          <nav
            aria-label="Documentos jurídicos"
            className="grid grid-cols-2 gap-1 rounded-full border border-border bg-card p-1"
          >
            <Link
              href="/terms"
              aria-current={isTerms ? "page" : undefined}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                isTerms
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <FileText className="size-3.5" aria-hidden="true" />
              Termos de Uso
            </Link>
            <Link
              href="/privacy"
              aria-current={!isTerms ? "page" : undefined}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                !isTerms
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Privacidade
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Cabeçalho do documento */}
        <section className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#00C7C4]/35 bg-[#00C7C4]/10 px-3 py-1 text-xs font-medium text-[#015363] dark:text-[#00C7C4]">
            {isTerms ? (
              <FileText className="size-3.5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="size-3.5" aria-hidden="true" />
            )}
            <span>{badge}</span>
          </div>

          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>

          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            {lead}
          </p>

          <dl className="mt-6 grid gap-3 border-t border-border pt-5 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="font-medium text-muted-foreground">Última atualização</dt>
              <dd className="mt-0.5 font-medium text-foreground">{updatedAt}</dd>
            </div>
            <div>
              <dt className="font-medium text-muted-foreground">{responsibleLabel}</dt>
              <dd className="mt-0.5 font-medium text-foreground">Mateus Araujo</dd>
            </div>
            <div>
              <dt className="font-medium text-muted-foreground">Contato</dt>
              <dd className="mt-0.5">
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="font-medium text-[#015363] underline-offset-2 hover:underline dark:text-[#00C7C4]"
                >
                  {CONTACT_EMAIL}
                </a>
              </dd>
            </div>
            <div>
              <dt className="font-medium text-muted-foreground">Aplicação oficial</dt>
              <dd className="mt-0.5">
                <a
                  href={OFFICIAL_URL}
                  className="font-medium text-[#015363] underline-offset-2 hover:underline dark:text-[#00C7C4]"
                >
                  minhacart.vercel.app
                </a>
              </dd>
            </div>
          </dl>
        </section>

        {/* Corpo com sumário lateral fixo no desktop */}
        <div className="mt-8 grid gap-8 lg:grid-cols-[230px_minmax(0,1fr)] lg:items-start">
          <aside className="hidden lg:sticky lg:top-24 lg:block">
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Nesta página
              </p>
              <nav aria-label="Sumário do documento" className="mt-3">
                <ul className="space-y-1.5 text-sm">
                  {sections.map((section) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        className="block rounded-lg px-2.5 py-1.5 text-[13px] leading-snug text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        {section.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>
          </aside>

          <article className="min-w-0 space-y-6">
            {children}

            {/* Rodapé de navegação e contato */}
            <footer className="rounded-2xl border border-border bg-card p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Dúvidas ou solicitações sobre sua conta?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    Entre em contato diretamente com o responsável pelo projeto ou consulte o documento complementar.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`mailto:${CONTACT_EMAIL}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <Mail className="size-3.5 text-[#015363] dark:text-[#00C7C4]" aria-hidden="true" />
                    Enviar e-mail
                  </a>
                  <Link
                    href={isTerms ? "/privacy" : "/terms"}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90"
                  >
                    {isTerms ? (
                      <>
                        <ShieldCheck className="size-3.5" aria-hidden="true" />
                        Ler Política de Privacidade
                      </>
                    ) : (
                      <>
                        <FileText className="size-3.5" aria-hidden="true" />
                        Ler Termos de Uso
                      </>
                    )}
                  </Link>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
                <span>Minha Carteira · Código aberto sob Licença MIT</span>
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-[#015363] dark:hover:text-[#00C7C4]"
                >
                  <span>Repositório no GitHub</span>
                  <ExternalLink className="size-3" aria-hidden="true" />
                </a>
              </div>
            </footer>
          </article>
        </div>
      </main>
    </div>
  );
}

/**
 * Seção padronizada para capítulos dos documentos jurídicos.
 */
export function LegalSection({
  id,
  number,
  title,
  children,
}: {
  id: string;
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 rounded-2xl border border-border bg-card p-5 sm:p-7"
    >
      <div className="flex items-baseline gap-2.5">
        <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#00C7C4]/15 text-xs font-semibold text-[#015363] dark:text-[#00C7C4]">
          {number}
        </span>
        <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
          {title}
        </h2>
      </div>
      <div className="mt-4 space-y-3.5 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
        {children}
      </div>
    </section>
  );
}

/**
 * Bloco de destaque para avisos relevantes dentro dos documentos jurídicos.
 */
export function LegalCallout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#00C7C4]/30 bg-[#00C7C4]/8 p-4 text-sm text-foreground">
      <p className="font-semibold text-[#015363] dark:text-[#00C7C4]">{title}</p>
      <div className="mt-1.5 text-muted-foreground">{children}</div>
    </div>
  );
}
