"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ComicItem } from "@/lib/types";
import { useSources } from "@/lib/useStore";
import { fetchList } from "@/lib/api";
import ComicGrid from "@/components/ComicGrid";

function SearchInner() {
  const params = useSearchParams();
  const sources = useSources();
  const siteId = params.get("site") ?? sources[0]?.id ?? "";
  const source = sources.find((s) => s.id === siteId);

  const [keyword, setKeyword] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [items, setItems] = useState<ComicItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const doSearch = async (q: string, site: string) => {
    const src = sources.find((s) => s.id === site);
    if (!src || !q.trim()) return;
    setLoading(true);
    setError("");
    try {
      const list = await fetchList(src, 1, q.trim());
      setItems(list);
      if (list.length === 0) setError("没有找到相关结果");
    } catch (e) {
      setError((e as Error).message);
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  // 带参数进入时自动搜索
  useEffect(() => {
    const q = params.get("q") ?? "";
    if (q && source) {
      setKeyword(q);
      setSubmitted(q);
      doSearch(q, source.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!source) return;
    setSubmitted(keyword);
    window.history.replaceState(null, "", `/search?site=${source.id}&q=${encodeURIComponent(keyword)}`);
    doSearch(keyword, source.id);
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-white">搜索</h1>

      <div className="flex flex-wrap items-center gap-3">
        <select
          className="input !w-auto"
          value={siteId}
          onChange={(e) => setSiteAndSearch(e.target.value)}
        >
          {sources.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <form onSubmit={submit} className="flex flex-1 gap-2">
          <input
            className="input"
            placeholder="输入漫画名称…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <button className="btn-primary" disabled={loading || !keyword.trim()}>
            {loading ? "搜索中…" : "搜索"}
          </button>
        </form>
      </div>

      {!source && (
        <div className="card p-10 text-center text-sm text-slate-500">
          请先到{" "}
          <Link href="/sources" className="text-indigo-400 hover:underline">
            源管理
          </Link>{" "}
          添加漫画源。
        </div>
      )}

      {error && <p className="text-sm text-rose-400">{error}</p>}

      {submitted && source && items.length > 0 && (
        <p className="text-xs text-slate-500">
          “{submitted}” 的结果（{items.length} 条）
        </p>
      )}

      {source && <ComicGrid source={source} items={items} loading={loading} />}

      {source && !submitted && !loading && (
        <div className="card p-10 text-center text-sm text-slate-500">
          输入关键词搜索漫画。支持跨源搜索？目前仅单源，可在源管理里切换。
        </div>
      )}
    </div>
  );

  function setSiteAndSearch(site: string) {
    window.history.replaceState(null, "", `/search?site=${site}`);
    const src = sources.find((s) => s.id === site);
    if (src && keyword) doSearch(keyword, site);
  }
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="card p-10 text-center text-sm text-slate-500">加载中…</div>}>
      <SearchInner />
    </Suspense>
  );
}
