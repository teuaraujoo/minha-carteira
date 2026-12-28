import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Figtree } from "next/font/google";
import "./globals.css";
import { NotificationsProvider } from "@/components/notifications/notifications-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { cn } from "@/lib/utils";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Minha Carteira - Gerenciador de Finanças Pessoais",
  description: "Controle de finanças pessoais, transações, categorias e orçamentos",
  applicationName: "Minha Carteira",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Minha Carteira",
  },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8FAFC" },
    { media: "(prefers-color-scheme: dark)", color: "#07111E" },
  ],
};

const themeInitScript = `(function(){try{var s=localStorage.getItem("mc-theme");var d=s==="dark";var r=document.documentElement;var m=document.querySelector('meta[name="color-scheme"]');var tc=d?"#07111E":"#F8FAFC";r.classList.toggle("dark",d);r.classList.toggle("light",!d);if(m)m.setAttribute("content",d?"dark":"light");document.querySelectorAll('meta[name="theme-color"]').forEach(function(el){el.setAttribute("content",tc);});}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={cn("h-full antialiased font-sans", geistSans.variable, geistMono.variable, figtree.variable)}
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#F8FAFC" />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full">
        <PwaProvider>
          <QueryProvider>
            <NotificationsProvider>{children}</NotificationsProvider>
          </QueryProvider>
        </PwaProvider>
      </body>
    </html>
  );
}
