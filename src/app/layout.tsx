import { BehaviorBeacon } from "@/components/noro-data/BehaviorBeacon";
import type { Metadata } from "next";
import { Geist, Geist_Mono, JetBrains_Mono, Outfit } from "next/font/google";
import "./globals.css";
import { AskAiProvider } from "@/components/noro-data/AskAiAssistant";
import { LaunchBeacon } from "@/components/noro-data/LaunchBeacon";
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

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "NORO — Verified Intelligence Operating Core",
  description:
    "Enterprise-grade company intelligence with evidence attached. AI-powered insights grounded in official sources.",
  applicationName: "NORO",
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
      className={`${geistSans.variable} ${geistMono.variable} ${outfit.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="min-h-dvh bg-[#0A0E1F] text-[#F8F9FB]">
        <SessionProvider><BehaviorBeacon />
          <AskAiProvider>
            <LaunchBeacon />
            {children}
          </AskAiProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
