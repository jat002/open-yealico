"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const NAV = [
  { href: "/", label: "书架" },
  { href: "/sources", label: "源管理" },
  { href: "/browse", label: "浏览" },
  { href: "/search", label: "搜索" },
];

export default function Header() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-ink-800 bg-ink-950/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold text-white">
          <span className="text-indigo-400">◈</span> Yealico Web
        </Link>

        {/* 桌面导航 */}
        <nav className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
                isActive(n.href)
                  ? "bg-ink-800 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {n.label}
            </Link>
          ))}
        </nav>

        {/* 移动端汉堡 */}
        <button
          className="btn-ghost !px-2.5 !py-1.5 md:hidden"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="菜单"
        >
          ☰
        </button>
      </div>

      {menuOpen && (
        <nav className="border-t border-ink-800 bg-ink-900 px-4 py-2 md:hidden">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={() => setMenuOpen(false)}
              className={`block rounded-lg px-3 py-2.5 text-sm ${
                isActive(n.href) ? "bg-ink-800 text-white" : "text-slate-400"
              }`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
