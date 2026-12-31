import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Figtree } from "next/font/google";
import "./globals.css";
import { NotificationsProvider } from "@/components/notifications/notifications-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { AppBootSplash } from "@/components/pwa/app-boot-splash";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import { NavigationProgressBar } from "@/components/ui/navigation-progress-bar";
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
    startupImage: [
      {
        url: "/splash/iphone-se-light.png",
        media:
          "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait) and (prefers-color-scheme: light)",
      },
      {
        url: "/splash/iphone-se-dark.png",
        media:
          "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait) and (prefers-color-scheme: dark)",
      },
      {
        url: "/splash/iphone-14-light.png",
        media:
          "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: light)",
      },
      {
        url: "/splash/iphone-14-dark.png",
        media:
          "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: dark)",
      },
      {
        url: "/splash/iphone-15-pro-light.png",
        media:
          "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: light)",
      },
      {
        url: "/splash/iphone-15-pro-dark.png",
        media:
          "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: dark)",
      },
      {
        url: "/splash/iphone-16-pro-light.png",
        media:
          "(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: light)",
      },
      {
        url: "/splash/iphone-16-pro-dark.png",
        media:
          "(device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: dark)",
      },
      {
        url: "/splash/iphone-15-max-light.png",
        media:
          "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: light)",
      },
      {
        url: "/splash/iphone-15-max-dark.png",
        media:
          "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: dark)",
      },
      {
        url: "/splash/iphone-16-max-light.png",
        media:
          "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: light)",
      },
      {
        url: "/splash/iphone-16-max-dark.png",
        media:
          "(device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait) and (prefers-color-scheme: dark)",
      },
    ],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F8FAFC" },
    { media: "(prefers-color-scheme: dark)", color: "#07111E" },
  ],
};

const themeInitScript = `(function(){try{var s=localStorage.getItem("mc-theme");var d=s==="dark"||(s!=="light"&&window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;var m=document.querySelector('meta[name="color-scheme"]');var tc=d?"#07111E":"#F8FAFC";r.classList.toggle("dark",d);r.classList.toggle("light",!d);if(m)m.setAttribute("content",d?"dark":"light");document.querySelectorAll('meta[name="theme-color"]').forEach(function(el){el.setAttribute("content",tc);});}catch(e){}})();`;

const pwaInstallCaptureScript = `(function(){try{window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__mcDeferredInstallPrompt=e;});window.addEventListener("appinstalled",function(){window.__mcDeferredInstallPrompt=null;});}catch(e){}})();`;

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
        <script dangerouslySetInnerHTML={{ __html: pwaInstallCaptureScript }} />
      </head>
      <body className="min-h-full">
        <AppBootSplash />
        <Suspense fallback={null}>
          <NavigationProgressBar />
        </Suspense>
        <PwaProvider>
          <QueryProvider>
            <NotificationsProvider>{children}</NotificationsProvider>
          </QueryProvider>
        </PwaProvider>
      </body>
    </html>
  );
}
