import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { AnonymousSessionProvider } from "@/components/auth/anonymous-session-provider";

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
  title: "CS2 Map Veto",
  description: "Professional CS2 map veto tool",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <AnonymousSessionProvider>{children}</AnonymousSessionProvider>
      </body>
    </html>
  );
}
