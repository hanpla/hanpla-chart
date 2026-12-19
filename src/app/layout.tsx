import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";

import { AppFooter } from "@/components/layout/app-footer";
import { AppHeader } from "@/components/layout/app-header";
import { AlertEngineHost } from "@/features/alerts/components/alert-engine-host";
import { AlertHeaderTrigger } from "@/features/alerts/components/alert-header-trigger";
import { MacroTickerBar } from "@/features/macro/components/macro-ticker-bar";

import { Providers } from "./providers";

import "./globals.css";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#09090b",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  title: "Hanpla Chart | 실시간 멀티-에셋 마켓 대시보드",
  description:
    "국내·미국 주식, 암호화폐, 김치 프리미엄 및 매크로 지표를 한 화면에서 모니터링하는 실시간 금융 터미널",
};

export type RootLayoutProps = {
  children: ReactNode;
};

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html
      lang="ko"
      data-color-scheme="kr"
      suppressHydrationWarning
      className={`dark ${jetbrainsMono.variable}`}
    >
      <head>
        <link
          rel="preconnect"
          href="https://cdn.jsdelivr.net"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          as="style"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="flex min-h-screen flex-col bg-terminal-bg font-sans text-terminal-primary antialiased">
        <Providers>
          <MacroTickerBar />
          <AppHeader alertSlot={<AlertHeaderTrigger />} />
          <main className="mx-auto w-full max-w-[1600px] flex-1 px-3 py-3 sm:px-5 sm:py-4">
            {children}
          </main>
          <AppFooter />
          <AlertEngineHost />
        </Providers>
      </body>
    </html>
  );
}
