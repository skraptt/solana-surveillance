import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <footer className="px-6 py-4 text-center text-xs text-zinc-500">
          Data:{" "}
          <a className="underline" href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer">
            CoinGecko
          </a>
          {" · "}
          <a
            className="underline"
            href="https://github.com/skraptt/solana-surveillance/blob/main/docs/methodology.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            Surveillance methodology (MiCA / MAR)
          </a>
        </footer>
      </body>
    </html>
  );
}
