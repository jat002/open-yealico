import type { Metadata, Viewport } from "next";
import "./globals.css";
import Header from "@/components/Header";

export const metadata: Metadata = {
  title: "Yealico Web — 网页版漫画阅读器",
  description: "仿照 Yealico 的网页版漫画阅读器：自建漫画源，浏览、搜索、收藏、阅读",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0d12",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen">
        <Header />
        <main className="mx-auto max-w-6xl px-4 pb-24 pt-4">{children}</main>
        <footer className="border-t border-ink-800 py-6 text-center text-xs text-slate-500">
          数据来自用户自行配置的公开源 · 仅供学习交流
        </footer>
      </body>
    </html>
  );
}
