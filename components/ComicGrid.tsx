"use client";

import Link from "next/link";
import type { ComicItem, Source } from "@/lib/types";
import { imgProxy } from "@/lib/api";

interface Props {
  source: Source;
  items: ComicItem[];
  loading?: boolean;
}

/** 漫画网格：封面卡片 + 标题 */
export default function ComicGrid({ source, items, loading }: Props) {
  if (loading) {
    return (
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="animate-pulse">
            <div className="aspect-[3/4] rounded-lg bg-ink-800" />
            <div className="mt-2 h-3.5 w-4/5 rounded bg-ink-800" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="card p-10 text-center text-sm text-slate-500">
        没有数据。检查源配置，或换一页试试。
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
      {items.map((item, idx) => (
        <Link
          key={`${item.idCode}-${idx}`}
          href={`/comic/${source.id}/${encodeURIComponent(item.idCode)}`}
          className="group block"
        >
          <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-ink-800">
            {item.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imgProxy(item.cover, source)}
                alt={item.title}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-3xl text-slate-700">
                ◈
              </div>
            )}
            {item.lastChapter && (
              <span className="absolute bottom-0 right-0 rounded-tl bg-black/70 px-1.5 py-0.5 text-[10px] text-slate-300">
                {item.lastChapter}
              </span>
            )}
          </div>
          <p className="mt-1.5 line-clamp-2 text-xs leading-snug text-slate-300 group-hover:text-white">
            {item.title}
          </p>
          {item.author && (
            <p className="mt-0.5 truncate text-[10px] text-slate-500">{item.author}</p>
          )}
        </Link>
      ))}
    </div>
  );
}
