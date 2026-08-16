"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ComicItem } from "@/lib/types";
import { useSources } from "@/lib/useStore";
import { fetchList } from "@/lib/api";
import ComicGrid from "@/components/ComicGrid";

function BrowseInner() {
  const params = useSearchParams();
  const siteId = params.get("site") ?? "";
  const sources = useSources();
  const source = sources.find((s) => s.id === siteId);

  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ComicItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // 切换源时重置
  useEffect(() => {
    setPage(1);
    setItems([]);
    setError("");
  }, [siteId]);

  useEffect(() => {
    if (!source) return;
    setLoading(true);
    setError("");
    fetchList(source, page)
      .then((list) => {
        setItems(list);
        if (list.length === 0 && page > 1) setError("这一页没有数据了，可能到底了");
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [source, page]);

  // 首次加载但还没有源时
  const firstLoad = sources.length > 0 && !siteId;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-white">浏览</h1>
        {/* 源切换 */}
        <select
          className="input !w-auto"
          value={siteId}
          onChange={(e) => {
            const v = e.target.value;
            window.history.pushState(null, "", v ? `/browse?site=${v}` : "/browse");
            setPage(1);
            setItems([]);
            // 触发重新渲染
            window.dispatchEvent(new PopStateEvent("popstate"));
          }}
        >
          <option value="">选择源…</option>
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {firstLoad && (
        <div className="card p-10 text-center text-sm text-slate-500">
          请先选择上方一个漫画源，或到{" "}
          <Link href="/sources" className="text-indigo-400 hover:underline">
            源管理
          </Link>{" "}
          添加新源。
        </div>
      )}

      {error && <p className="text-sm text-rose-400">{error}</p>}

      {source && <ComicGrid source={source} items={items} loading={loading} />}

      {/* 分页 */}
      {source && items.length > 0 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button className="btn-ghost" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>
            上一页
          </button>
          <span className="text-sm text-slate-500">第 {page} 页</span>
          <button className="btn-ghost" disabled={loading} onClick={() => setPage(page + 1)}>
            下一页
          </button>
        </div>
      )}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <Suspense fallback={<div className="card p-10 text-center text-sm text-slate-500">加载中…</div>}>
      <BrowseInner />
    </Suspense>
  );
}
