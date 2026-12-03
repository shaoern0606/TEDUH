import type { Metadata, Viewport } from "next";
import { Archivo_Black, Fira_Sans } from "next/font/google";
import "./globals.css";
import { BottomBar } from "@/components/BottomBar";
import { SwRegister } from "@/components/SwRegister";

const archivo = Archivo_Black({ weight: "400", subsets: ["latin"], variable: "--font-archivo-black", display: "swap" });
const fira = Fira_Sans({ weight: ["400", "600", "700"], subsets: ["latin"], variable: "--font-fira", display: "swap" });

export const metadata: Metadata = {
  title: "TEDUH",
  description: "Amaran haba dan rehat untuk penghantar.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0E6B4E",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ms" className={`${archivo.variable} ${fira.variable}`}>
      <body className="font-sans antialiased bg-bg text-ink">
        <SwRegister />
        <div className="mx-auto min-h-dvh w-full max-w-[480px]">{children}<BottomBar /></div>
      </body>
    </html>
  );
}