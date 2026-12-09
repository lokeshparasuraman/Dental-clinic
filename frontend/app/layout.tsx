/**
 * Root App Router layout: loads the Inter variable font as the crisp cross-platform
 * fallback behind Apple's native SF Pro (`-apple-system`, `BlinkMacSystemFont`),
 * and defines site-wide metadata.
 */
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Dental Clinic | Dharmapuri, Tamil Nadu",
  description:
    "Preventive, cosmetic, restorative, and family dentistry in Dharmapuri, Tamil Nadu.",
  other: {
    "color-scheme": "light only",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "only light",
  themeColor: "#f5f6f8",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} h-full`}>
      <body className="min-h-full flex flex-col selection:bg-accent/15 selection:text-ink">
        {children}
      </body>
    </html>
  );
}
