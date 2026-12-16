import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: "ToneGuard AI â€” Say it better, before you send it",
  description: "Review the tone of work messages, identify communication risks, and write clearer, more considerate responses with AI.",
  applicationName: "ToneGuard AI",
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: process.env.APP_URL || "http://localhost:3000",
    siteName: "ToneGuard AI",
    title: "ToneGuard AI â€” Say it better, before you send it",
    description: "Review message tone, spot communication risks, and create clearer, more considerate responses.",
  },
  twitter: {
    card: "summary",
    title: "ToneGuard AI â€” Say it better, before you send it",
    description: "AI-powered tone review and message rewriting for better communication.",
  },
  icons: { icon: "/favicon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f8fa",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

