import { BehaviorBeacon } from "@/components/noro-data/BehaviorBeacon";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif, JetBrains_Mono, Outfit } from "next/font/google";
import "./globals.css";
import "@/styles/n0ro.css";
import { AskAiProvider } from "@/components/noro-data/AskAiAssistant";
import { LaunchVisit } from "@/components/noro-data/LaunchVisit";
import { SessionProvider } from "@/components/noro-data/session";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "N0RO — Company intelligence with evidence attached",
  description:
    "N0RO Leads, Commerce, Verify and Intelligence: company data from official registries and public sources, with the source, date and confidence on every fact.",
  applicationName: "N0RO",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: ["/favicon.ico"],
  },
  manifest: "/site.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${outfit.variable} ${jetbrains.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="n-app min-h-dvh bg-[#07080f] text-[var(--fg-1)]">
        <SessionProvider><BehaviorBeacon />
          <AskAiProvider>
            <LaunchVisit />
            {children}
          </AskAiProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
