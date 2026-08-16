"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useSource, api } from "@/lib/useStore";
import { fetchGallery, imgProxy } from "@/lib/api";
import { getProgress } from "@/lib/store";

type ReaderMode = "paged" | "scroll";

export default function ReaderPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm text-slate-500">加载中…</div>}>
      <ReaderInner />
    </Suspense>
  );
}

function ReaderInner() {
  const params = useParams<{ siteId: string; comicId: string; chapterId: string }>();
  const searchParams = useSearchParams();
  const siteId = params.siteId;
  const comicId = decodeURIComponent(params.comicId);
  const chapterId = decodeURIComponent(params.chapterId);
  const source = useSource(siteId);
  // URL 携带的标题（详情页传入，用于历史记录展示）
  const comicTitle = searchParams.get("t") || comicId;
  const chapterTitle = searchParams.get("c") || chapterId;

  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<ReaderMode>("paged");
  const [current, setCurrent] = useState(0); // paged 模式的当前页
  const [showBar, setShowBar] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  // 加载章节图片
  useEffect(() => {
    if (!source) return;
    setLoading(true);
    setError("");
    setImages([]);
    setCurrent(0);
    fetchGallery(source, chapterId)
      .then((g) => {
        setImages(g.images);
        // 恢复本漫画阅读进度
        const p = getProgress(siteId, comicId);
        if (p && p.chapterId === chapterId) setCurrent(p.imageIndex);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, chapterId]);

  // 记录进度
  useEffect(() => {
    if (!source || images.length === 0) return;
    api.setProgress({
      siteId,
      comicId,
      chapterId,
      imageIndex: current,
      totalImages: images.length,
      updatedAt: Date.now(),
    });
    api.recordHistory({
      siteId,
      idCode: comicId,
      title: comicTitle,
      cover: undefined,
      lastChapterId: chapterId,
      lastChapterTitle: chapterTitle,
      lastImageIndex: current,
      totalImages: images.length,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, images.length]);

  // 键盘翻页（paged 模式）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode !== "paged") return;
      if (e.key === "ArrowLeft") setCurrent((c) => Math.max(0, c - 1));
      if (e.key === "ArrowRight" || e.key === " ") {
        setCurrent((c) => Math.min(images.length - 1, c + 1));
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, images.length]);

  // 滚动模式：记录当前可视图片
  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || mode !== "scroll") return;
    const imgs = el.querySelectorAll("img");
    for (let i = 0; i < imgs.length; i++) {
      const r = imgs[i].getBoundingClientRect();
      if (r.top >= 0 && r.top < window.innerHeight * 0.6) {
        setCurrent(i);
        break;
      }
    }
  }, [mode]);

  if (!source) {
    return <div className="card p-10 text-center text-sm text-slate-500">源不存在。</div>;
  }

  if (loading) {
    return (
      <div className="flex h-[70vh] items-center justify-center text-sm text-slate-500">
        <span className="animate-spin mr-2 inline-block h-4 w-4 rounded-full border-2 border-indigo-500 border-t-transparent" />
        正在加载章节图片…
      </div>
    );
  }

  if (error) {
    return (
      <div className="card p-10 text-center text-sm text-rose-400">
        {error}
        <div className="mt-4">
          <Link href={`/comic/${siteId}/${encodeURIComponent(comicId)}`} className="btn-ghost">
            ← 返回详情
          </Link>
        </div>
      </div>
    );
  }

  const total = images.length;

  return (
    <div className="-mx-4 md:mx-0">
      {/* 顶部工具条 */}
      <div className="mb-3 flex items-center justify-between gap-2 rounded-xl bg-ink-900 px-3 py-2 md:mx-0 mx-4">
        <Link
          href={`/comic/${siteId}/${encodeURIComponent(comicId)}`}
          className="btn-ghost !px-3 !py-1.5 text-xs"
        >
          ← 返回
        </Link>
        <div className="flex items-center gap-1">
          <button
            className={`rounded-lg px-3 py-1.5 text-xs ${mode === "paged" ? "bg-indigo-600 text-white" : "bg-ink-800 text-slate-400"}`}
            onClick={() => setMode("paged")}
          >
            翻页
          </button>
          <button
            className={`rounded-lg px-3 py-1.5 text-xs ${mode === "scroll" ? "bg-indigo-600 text-white" : "bg-ink-800 text-slate-400"}`}
            onClick={() => setMode("scroll")}
          >
            滚动
          </button>
          <button
            className="rounded-lg bg-ink-800 px-3 py-1.5 text-xs text-slate-400 hover:text-white"
            onClick={() => setShowBar(!showBar)}
          >
            {showBar ? "隐藏" : "显示"}
          </button>
        </div>
        <span className="text-xs text-slate-400">
          {mode === "paged" ? `${current + 1} / ${total}` : `${total} 张`}
        </span>
      </div>

      {/* 翻页模式 */}
      {mode === "paged" && (
        <div className="relative">
          <div
            className="flex min-h-[80vh] items-center justify-center overflow-hidden rounded-xl bg-black"
            onClick={(e) => {
              // 点击左/右半区翻页
              const r = e.currentTarget.getBoundingClientRect();
              if (e.clientX < r.left + r.width / 2) setCurrent((c) => Math.max(0, c - 1));
              else setCurrent((c) => Math.min(total - 1, c + 1));
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={images[current]}
              src={imgProxy(images[current], source)}
              alt={`第 ${current + 1} 页`}
              className="max-h-[82vh] w-auto select-none object-contain"
              draggable={false}
            />
            {/* 左右翻页热区 */}
            <button
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white opacity-0 transition-opacity hover:opacity-100"
              disabled={current <= 0}
              onClick={(e) => {
                e.stopPropagation();
                setCurrent((c) => Math.max(0, c - 1));
              }}
              aria-label="上一页"
            >
              ‹
            </button>
            <button
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white opacity-0 transition-opacity hover:opacity-100"
              disabled={current >= total - 1}
              onClick={(e) => {
                e.stopPropagation();
                setCurrent((c) => Math.min(total - 1, c + 1));
              }}
              aria-label="下一页"
            >
              ›
            </button>
          </div>

          {/* 底部导航 */}
          <div className="mt-3 flex items-center justify-between gap-2">
            <button className="btn-ghost" disabled={current <= 0} onClick={() => setCurrent(0)}>
              ⟪ 首页
            </button>
            <div className="flex gap-2">
              <button
                className="btn-primary"
                disabled={current >= total - 1}
                onClick={() => setCurrent(total - 1)}
              >
                最后一页 ⟫
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 滚动模式 */}
      {mode === "scroll" && (
        <div ref={scrollRef} onScroll={onScroll} className="space-y-2">
          {images.map((img, i) => (
            <div key={`${img}-${i}`} className="overflow-hidden rounded-xl bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgProxy(img, source)}
                alt={`第 ${i + 1} 页`}
                loading={i < 4 ? "eager" : "lazy"}
                className="w-full object-contain"
              />
            </div>
          ))}
          <div className="py-4 text-center text-sm text-slate-500">— 本章结束 —</div>
        </div>
      )}
    </div>
  );
}
