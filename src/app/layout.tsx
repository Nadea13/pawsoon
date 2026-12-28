import type { Metadata } from "next";
import { Fredoka, JetBrains_Mono, Mitr, Noto_Sans_Thai, Nunito, Pacifico } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/context/ThemeContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { Toaster } from "sonner";
import { Analytics } from "@vercel/analytics/react";
import { DevLineSwitcher } from "@/components/DevLineSwitcher";

const nunito = Nunito({
  variable: "--font-nunito",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

const notoSansThai = Noto_Sans_Thai({
  variable: "--font-noto-sans-thai",
  weight: ["400", "500", "600", "700"],
  subsets: ["thai"],
  display: "swap",
});

const fredoka = Fredoka({
  variable: "--font-fredoka",
  weight: ["500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

const pacifico = Pacifico({
  variable: "--font-pacifico",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

const mitr = Mitr({
  variable: "--font-mitr",
  weight: ["400", "500", "600"],
  subsets: ["thai", "latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "PawSoon • ระบบจองรับฝากและอาบน้ำสัตว์เลี้ยง",
  description:
    "ระบบจองคิวอาบน้ำ-ตัดขน และรับฝากดูแลสัตว์เลี้ยง (Pet Hotel & Grooming) พร้อมตรวจสลิปมัดจำอัตโนมัติ 3 คลิกผ่าน LINE LIFF & Web",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${nunito.variable} ${notoSansThai.variable} ${fredoka.variable} ${pacifico.variable} ${mitr.variable} ${jetbrainsMono.variable} font-sans h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col bg-[#FAF7F2] dark:bg-[#161412] text-stone-900 dark:text-stone-100 text-base leading-relaxed">
        <ThemeProvider>
          <LanguageProvider>
            {children}
            <Toaster position="top-center" richColors closeButton />
            {process.env.NODE_ENV === "development" && <DevLineSwitcher />}
          </LanguageProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
