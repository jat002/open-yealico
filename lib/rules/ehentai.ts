import * as cheerio from "cheerio";
import type { Source, ComicItem, ComicDetail, Chapter, GalleryData } from "../types";
import { FetchError } from "./fetcher";

/**
 * e-hentai.org 内置处理器
 *
 * e-hentai 是服务端渲染站点，但图片抓取需要特殊处理：
 * - 详情页每页只显示 20 张缩略图（?p=N 分页），需遍历收集全部图片页 URL
 * - 每张图一个独立图片页，原图在 img#img
 * - 图片页 URL 需并发抓取才有可接受的性能
 *
 * 结构：整个 gallery 作为单个章节，gallery 处理器收集全部图片页 URL 后并发抓原图。
 */

const DOMAIN = "e-hentai.org";
const BASE = `https://${DOMAIN}`;
const THUMBS_PER_PAGE = 20;

function ua(): Record<string, string> {
  return {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0",
    Referer: "https://e-hentai.org/",
  };
}

async function getText(url: string): Promise<string> {
  const res = await fetch(url, { headers: ua(), cache: "no-store" });
  if (!res.ok) {
    throw new FetchError(`e-hentai 请求失败 HTTP ${res.status}（${url.slice(0, 80)}）`);
  }
  return res.text();
}

/** 并发受限的 map（失败项返回 null） */
async function mapLimit<T, R>(
  arr: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<(R | null)[]> {
  const results: (R | null)[] = new Array(arr.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, arr.length) }, async () => {
    while (idx < arr.length) {
      const i = idx++;
      try {
        results[i] = await fn(arr[i]);
      } catch {
        results[i] = null;
      }
    }
  });
  await Promise.all(workers);
  return results;
}

function absUrl(u: string): string {
  return u.startsWith("http") ? u : `${BASE}${u}`;
}

/** 列表页解析（服务端渲染 HTML） */
function parseListHtml(html: string): ComicItem[] {
  const $ = cheerio.load(html);
  const items: ComicItem[] = [];
  $("table.itg tr").each((_, el) => {
    const item = $(el);
    const title = item.find("div.glink").first().text().trim();
    if (!title) return; // 表头等无标题行
    const href = item.find('a[href*="e-hentai.org/g/"]').first().attr("href");
    if (!href) return;
    const cover = item.find("div.glthumb img").first().attr("src") || "";
    items.push({
      title,
      idCode: absUrl(href),
      cover: cover.startsWith("data:") ? undefined : cover,
    });
  });
  return items;
}

/** 列表 / 搜索 */
export async function fetchEhentaiList(source: Source, page: number, keyword?: string): Promise<ComicItem[]> {
  const url = keyword
    ? `${BASE}/?f_search=${encodeURIComponent(keyword)}&page=${page}`
    : `${BASE}/?page=${page}`;
  const html = await getText(url);
  return parseListHtml(html);
}

/** 详情：整个 gallery 作为单个章节 */
export async function fetchEhentaiDetail(source: Source, idCode: string): Promise<ComicDetail> {
  const galleryUrl = absUrl(idCode);
  const firstHtml = await getText(galleryUrl);
  const $ = cheerio.load(firstHtml);
  const title = $("#gn").text().trim() || `Gallery ${galleryUrl}`;
  const cover = $("div.gm img").first().attr("src") || undefined;
  const desc = $("#gd2").text().trim() || undefined;

  // 图片总数（"Showing 1 - 20 of 212 images"）
  const totalMatch = firstHtml.match(/Showing[\s\S]*?of ([\d,]+) images/);
  const total = totalMatch ? parseInt(totalMatch[1].replace(/,/g, ""), 10) : 0;

  const chapter: Chapter = {
    id: galleryUrl,
    title: total > 0 ? `${title}（${total} 页）` : title,
    url: galleryUrl,
  };
  return { title, cover, description: desc, chapters: [chapter] };
}

/**
 * 章节图片：从 gallery 详情页收集全部图片页 URL，并发抓原图
 * cidCode = gallery 详情页 URL
 */
export async function fetchEhentaiGallery(source: Source, cidCode: string): Promise<GalleryData> {
  const galleryUrl = absUrl(cidCode);
  const firstHtml = await getText(galleryUrl);

  // 图片总数
  const totalMatch = firstHtml.match(/Showing[\s\S]*?of ([\d,]+) images/);
  const total = totalMatch ? parseInt(totalMatch[1].replace(/,/g, ""), 10) : 0;

  // 1. 收集所有图片页 URL：并发抓详情页分页（每页 20 个缩略图）
  const pageCount = total > 0 ? Math.ceil(total / THUMBS_PER_PAGE) : 1;
  const pageUrls = Array.from({ length: pageCount }, (_, i) =>
    i === 0 ? galleryUrl : `${galleryUrl.replace(/\/+$/, "")}?p=${i}`
  );
  const pages = await mapLimit(pageUrls, 4, (u) => getText(u));
  const seen = new Set<string>();
  const imagePageUrls: string[] = [];
  for (const html of pages) {
    if (!html) continue;
    const $p = cheerio.load(html);
    $p("div#gdt a").each((_, el) => {
      const href = $p(el).attr("href");
      if (!href) return;
      const abs = absUrl(href);
      if (seen.has(abs)) return;
      seen.add(abs);
      imagePageUrls.push(abs);
    });
  }

  // 2. 并发抓所有图片页取原图（img#img）
  const images: string[] = [];
  const rawImages = await mapLimit(imagePageUrls, 6, async (pageUrl) => {
    const html = await getText(pageUrl);
    const $img = cheerio.load(html);
    const src = $img("#img").attr("src");
    return src || "";
  });
  for (const src of rawImages) {
    if (src) images.push(src);
  }

  return { images };
}
