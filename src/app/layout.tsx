import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";

import { MobileNav, Sidebar } from "@/components/shell/nav";
import { SearchBox } from "@/components/shell/SearchBox";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Long-tail Solana market surveillance",
  description: "MAR Annex I-style risk signals for long-tail Solana tokens, powered by CoinGecko onchain data.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full">
        <div className="contents print:hidden">
          <Suspense fallback={<div className="hidden w-56 shrink-0 bg-slate-900 md:block" />}>
            <Sidebar />
          </Suspense>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-10 print:hidden border-b border-zinc-200 bg-white/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
            <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <SearchBox />
              <span className="hidden rounded-full border border-teal-600/40 bg-teal-50 px-3 py-1 text-xs font-semibold whitespace-nowrap text-teal-800 sm:inline dark:bg-teal-950 dark:text-teal-300">
                Solana · Mainnet
              </span>
            </div>
            <Suspense>
              <MobileNav />
            </Suspense>
          </header>
          {children}
          <footer className="px-6 py-4 text-center text-xs text-zinc-500 print:hidden">
            Powered by{" "}
            <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">
              Coingecko API
            </a>
            {" · "}
            <a className="underline" href="https://github.com/skraptt/solana-surveillance/blob/main/docs/methodology.md" target="_blank" rel="noopener noreferrer">
              Surveillance methodology (MiCA / MAR)
            </a>
          </footer>
        </div>
      </body>
    </html>
  );
}
