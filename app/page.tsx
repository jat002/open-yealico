"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DEFAULT_SOURCES } from "@/lib/default-sources";
import { useSources, useFavorites, useHistory, api } from "@/lib/useStore";
import { imgProxy } from "@/lib/api";

export default function HomePage() {
  const sources = useSources();
  const favorites = useFavorites();
  const history = useHistory();
  const [seeded, setSeeded] = useState(false);

  // 首次使用：把内置示例源导入本地
  useEffect(() => {
    if (seeded) return;
    setSeeded(true);
    for (const s of DEFAULT_SOURCES) {
      if (!sources.some((x) => x.id === s.id)) {
        api.addSource(s);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seeded]);

  return (
    <div className="space-y-8">
      {/* 最近阅读 */}
      {history.length > 0 && (
        <section>
          <h2 className="mb-3 text-base font-semibold text-white">最近阅读</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {history.slice(0, 12).map((h) => {
              const source = sources.find((s) => s.id === h.siteId);
              return (
                <Link
                  key={`${h.siteId}-${h.idCode}`}
                  href={`/comic/${h.siteId}/${encodeURIComponent(h.idCode)}`}
                  className="group block"
                >
                  <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-ink-800">
                    {h.cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imgProxy(h.cover, source)}
                        alt={h.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1 pt-4 text-[10px] text-slate-300">
                      {h.lastChapterTitle ?? "读到一半"}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-1 text-xs text-slate-300">{h.title}</p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 收藏书架 */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">我的书架</h2>
          <span className="text-xs text-slate-500">{favorites.length} 部收藏</span>
        </div>
        {favorites.length === 0 ? (
          <div className="card p-10 text-center text-sm text-slate-500">
            书架空空如也。去{" "}
            <Link href="/browse" className="text-indigo-400 hover:underline">
              浏览
            </Link>{" "}
            找点漫画收藏吧。
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
            {favorites.map((f) => {
              const source = sources.find((s) => s.id === f.siteId);
              return (
                <Link
                  key={`${f.siteId}-${f.idCode}`}
                  href={`/comic/${f.siteId}/${encodeURIComponent(f.idCode)}`}
                  className="group block"
                >
                  <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-ink-800">
                    {f.cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imgProxy(f.cover, source)}
                        alt={f.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <p className="mt-1.5 line-clamp-1 text-xs text-slate-300">{f.title}</p>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 源快捷入口 */}
      <section>
        <h2 className="mb-3 text-base font-semibold text-white">漫画源</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {sources.map((s) => (
            <Link
              key={s.id}
              href={`/browse?site=${s.id}`}
              className="card group flex items-center gap-3 p-3.5 transition-colors hover:border-indigo-700"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-600/20 text-lg text-indigo-400">
                ◈
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">{s.name}</p>
                <p className="truncate text-xs text-slate-500">{s.domain}</p>
              </div>
            </Link>
          ))}
          <Link
            href="/sources"
            className="card flex items-center justify-center gap-1.5 border-dashed p-3.5 text-sm text-slate-500 transition-colors hover:border-indigo-700 hover:text-indigo-400"
          >
            ＋ 添加源
          </Link>
        </div>
      </section>
    </div>
  );
}
