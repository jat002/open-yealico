"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { ComicDetail } from "@/lib/types";
import { useSource, useProgress, api } from "@/lib/useStore";
import { fetchDetail, imgProxy } from "@/lib/api";
import { isFavorite } from "@/lib/store";

export default function ComicDetailPage() {
  const params = useParams<{ siteId: string; idCode: string }>();
  const siteId = params.siteId;
  const idCode = decodeURIComponent(params.idCode);
  const source = useSource(siteId);
  const progress = useProgress(siteId, idCode);

  const [detail, setDetail] = useState<ComicDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fav, setFav] = useState(false);
  const [chaptersExpanded, setChaptersExpanded] = useState(false);

  useEffect(() => {
    if (!source) return;
    setLoading(true);
    setError("");
    fetchDetail(source, idCode)
      .then(setDetail)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [source, idCode]);

  useEffect(() => {
    if (!source) return;
    setFav(isFavorite(siteId, idCode));
    // 记录历史
    api.recordHistory({
      siteId,
      idCode,
      title: detail?.title ?? idCode,
      cover: detail?.cover,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail?.title]);

  if (!source) {
    return <div className="card p-10 text-center text-sm text-slate-500">源不存在，请检查源管理。</div>;
  }

  if (loading) {
    return (
      <div className="flex animate-pulse gap-5">
        <div className="h-64 w-44 shrink-0 rounded-lg bg-ink-800" />
        <div className="flex-1 space-y-3">
          <div className="h-7 w-2/3 rounded bg-ink-800" />
          <div className="h-4 w-1/3 rounded bg-ink-800" />
          <div className="h-4 w-full rounded bg-ink-800" />
          <div className="h-4 w-5/6 rounded bg-ink-800" />
        </div>
      </div>
    );
  }

  if (error) {
    return <div className="card p-10 text-center text-sm text-rose-400">{error}</div>;
  }

  if (!detail) return null;

  const firstUnreadChapter =
    progress && detail.chapters.length > 0
      ? detail.chapters.findIndex((c) => c.id === progress.chapterId)
      : -1;
  const continueChapter = firstUnreadChapter >= 0 ? detail.chapters[firstUnreadChapter] : null;

  // 阅读器链接（携带标题用于历史记录展示）
  const readerHref = (ch: { id: string; title: string }) =>
    `/reader/${siteId}/${encodeURIComponent(idCode)}/${encodeURIComponent(ch.id)}?t=${encodeURIComponent(detail.title)}&c=${encodeURIComponent(ch.title)}`;

  return (
    <div className="space-y-6">
      {/* 顶部信息 */}
      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="relative w-36 shrink-0 sm:w-44">
          {detail.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imgProxy(detail.cover, source)}
              alt={detail.title}
              className="w-full rounded-xl border border-ink-700"
            />
          ) : (
            <div className="flex aspect-[3/4] items-center justify-center rounded-xl bg-ink-800 text-4xl text-slate-700">
              ◈
            </div>
          )}
          <button
            className={`btn absolute right-2 top-2 !px-2.5 !py-1.5 text-xs ${
              fav ? "btn-primary" : "btn-ghost"
            }`}
            onClick={() => {
              const added = api.toggleFavorite({
                siteId,
                idCode,
                title: detail.title,
                cover: detail.cover,
                addedAt: Date.now(),
              });
              setFav(added);
            }}
          >
            {fav ? "★ 已收藏" : "☆ 收藏"}
          </button>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <h1 className="text-2xl font-bold text-white">{detail.title}</h1>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-400">
            {detail.author && (
              <span>
                作者：<span className="text-slate-300">{detail.author}</span>
              </span>
            )}
            {detail.category && (
              <span>
                分类：<span className="text-slate-300">{detail.category}</span>
              </span>
            )}
            {detail.status && <span className="text-slate-300">{detail.status}</span>}
            {detail.updateTime && (
              <span>
                更新：<span className="text-slate-300">{detail.updateTime}</span>
              </span>
            )}
          </div>
          {detail.description && (
            <p className="line-clamp-4 max-w-3xl text-sm leading-relaxed text-slate-400">
              {detail.description}
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-2">
            {continueChapter && (
              <Link className="btn-primary" href={readerHref(continueChapter)}>
                继续阅读（{progress?.imageIndex ?? 1}/{progress?.totalImages ?? ""}）
              </Link>
            )}
            {detail.chapters.length > 0 && !continueChapter && (
              <Link
                className="btn-primary"
                href={readerHref(detail.chapters[detail.chapters.length - 1])}
              >
                开始阅读
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* 章节列表 */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            章节列表（{detail.chapters.length}）
          </h2>
          {detail.chapters.length > 10 && (
            <button
              className="text-xs text-indigo-400 hover:underline"
              onClick={() => setChaptersExpanded(!chaptersExpanded)}
            >
              {chaptersExpanded ? "收起" : "展开全部"}
            </button>
          )}
        </div>
        {detail.chapters.length === 0 ? (
          <div className="card p-8 text-center text-sm text-slate-500">
            暂无章节。可能是规则配置问题，请在源管理中调整 detailRule.chapterRule。
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {detail.chapters.map((ch, idx) => {
              const visible = chaptersExpanded || detail.chapters.length <= 10 || idx >= detail.chapters.length - 5;
              if (!visible) return null;
              const isCurrent = progress?.chapterId === ch.id;
              return (
                <Link
                  key={ch.id}
                  href={readerHref(ch)}
                  className={`card group flex items-center gap-2 px-3 py-2.5 text-sm transition-colors ${
                    isCurrent
                      ? "border-indigo-600 bg-indigo-600/10 text-indigo-300"
                      : "hover:border-indigo-700 hover:text-white"
                  }`}
                >
                  {isCurrent && <span className="text-indigo-400">●</span>}
                  <span className="truncate text-slate-300 group-hover:text-white">
                    {ch.title || `第 ${idx + 1} 话`}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
