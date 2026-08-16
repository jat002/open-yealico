import * as cheerio from "cheerio";
import { JSONPath } from "jsonpath-plus";
import type {
  ComicItem,
  ComicDetail,
  Chapter,
  GalleryData,
  Source,
} from "../types";
import { fillUrl } from "./parse";
import { fetchText } from "./fetcher";
import { evalSelector } from "./selector";
import { fetchHitomiList, searchHitomi, fetchHitomiDetail, fetchHitomiGallery } from "./hitomi";
import { fetchEhentaiList, fetchEhentaiDetail, fetchEhentaiGallery } from "./ehentai";

/**
 * 主引擎：list / search / detail / gallery 四步抓取
 */

export interface EngineResult<T> {
  data: T;
  page?: number;
}

/** 检测内容是否为 JSON */
function looksLikeJson(html: string): boolean {
  const t = html.trimStart();
  return t.startsWith("{") || t.startsWith("[");
}

/**
 * 安全的 JSONPath 查询：jsonpath-plus 对单节点路径返回 [node]，
 * 若该节点本身是数组则解包，返回真正的数组
 */
function jsonQuery(path: string, json: unknown): unknown[] {
  try {
    const r = JSONPath({ path, json: json as object }) as unknown as unknown[];
    if (r.length === 1 && Array.isArray(r[0])) return r[0] as unknown[];
    return r;
  } catch {
    return [];
  }
}

function charsetFlag(source: Source, step: "Index" | "Detail" | "Gallery" | "Search"): string | undefined {
  const flags = source.flags ?? [];
  for (const f of flags) {
    const m = /^(gbk|big5|utf8)Charset(Index|Detail|Gallery|Search)$/i.exec(f);
    if (m && m[2] === step) return m[1].toLowerCase() === "utf8" ? "utf-8" : m[1].toLowerCase();
  }
  // 全局编码标志（Yealico 老版本风格）
  if (source.flags?.includes("gbkCharsetAll")) return "gbk";
  return undefined;
}

function isPost(source: Source, step: "Index" | "Detail" | "Gallery" | "Search"): boolean {
  const flags = source.flags ?? [];
  const key = `post${step}` as const;
  return flags.includes(key) || flags.includes("postAll");
}

/** HTML 场景：解析列表 */
function parseListHtml(html: string, source: Source): ComicItem[] {
  const $ = cheerio.load(html);
  const rule = source.listRule;
  if (!rule?.item) return [];
  const items = $(rule.item).toArray();
  const list: ComicItem[] = [];
  for (const el of items) {
    const item = $(el);
    const title = evalSelector(item, rule.title, { $ });
    if (!title) continue;
    const idCode = evalSelector(item, rule.idCode, { $ });
    if (!idCode) continue;
    list.push({
      title,
      idCode,
      cover: evalSelector(item, rule.cover, { $ }) || undefined,
      author: evalSelector(item, rule.author, { $ }) || undefined,
      category: evalSelector(item, rule.category, { $ }) || undefined,
      status: evalSelector(item, rule.status, { $ }) || undefined,
      lastChapter: evalSelector(item, rule.lastChapter, { $ }) || undefined,
    });
  }
  return list;
}

/** JSON 场景：解析列表 */
function parseListJson(json: unknown, source: Source): ComicItem[] {
  const rule = source.listRule;
  const path = rule.itemJsonPath ?? "$";
  const items = jsonQuery(path, json);
  if (!Array.isArray(items)) return [];
  return items
    .map((it) => {
      const title = evalSelector(it, rule.title, { html: false });
      if (!title) return null;
      const idCode = evalSelector(it, rule.idCode, { html: false });
      if (!idCode) return null;
      const rawCover = evalSelector(it, rule.cover, { html: false });
      let cover = rawCover || undefined;
      // 封面模板：{idCode:} {cover:} 拼接（MangaDex 等 JSON 源常用）
      if (rule.coverTemplate && rawCover) {
        cover = rule.coverTemplate
          .replace(/\{idCode:\}/g, idCode)
          .replace(/\{cover:\}/g, rawCover);
      }
      return {
        title,
        idCode,
        cover,
        author: evalSelector(it, rule.author, { html: false }) || undefined,
        category: evalSelector(it, rule.category, { html: false }) || undefined,
        status: evalSelector(it, rule.status, { html: false }) || undefined,
        lastChapter: evalSelector(it, rule.lastChapter, { html: false }) || undefined,
      } as ComicItem;
    })
    .filter((x): x is ComicItem => x !== null);
}

/** 列表 / 搜索 */
export async function fetchList(
  source: Source,
  page = 1,
  keyword?: string
): Promise<ComicItem[]> {
  // 内置处理器优先
  if (source.handler === "hitomi") {
    return keyword ? searchHitomi(source, keyword, page) : fetchHitomiList(source, page);
  }
  if (source.handler === "ehentai") {
    return fetchEhentaiList(source, page, keyword);
  }
  const template = keyword ? source.searchUrl : source.indexUrl;
  if (!template) return [];
  const step = keyword ? "Search" : "Index";
  const url = fillUrl(template, { page, keyword }, source);

  const isPostReq = isPost(source, step);
  const html = await fetchText(url, source, {
    method: isPostReq ? "POST" : "GET",
    body: isPostReq ? keyword || "" : undefined,
    charset: charsetFlag(source, step),
  });

  if (looksLikeJson(html)) {
    let json: unknown;
    try {
      json = JSON.parse(html);
    } catch {
      return [];
    }
    return parseListJson(json, source);
  }
  return parseListHtml(html, source);
}

/** 详情 + 章节 */
export async function fetchDetail(source: Source, idCode: string): Promise<ComicDetail> {
  if (source.handler === "hitomi") {
    return fetchHitomiDetail(source, idCode);
  }
  if (source.handler === "ehentai") {
    return fetchEhentaiDetail(source, idCode);
  }
  const detailRule = source.detailRule;
  const url = fillUrl(source.detailUrl ?? "", { idCode }, source);
  const isPostReq = isPost(source, "Detail");
  const html = await fetchText(url, source, {
    method: isPostReq ? "POST" : "GET",
    body: isPostReq ? idCode : undefined,
    charset: charsetFlag(source, "Detail"),
  });

  // JSON 详情
  if (looksLikeJson(html)) {
    let json: unknown;
    try {
      json = JSON.parse(html);
    } catch {
      json = null;
    }
    if (json) {
      const title = evalSelector(json, detailRule?.title, { html: false }) || "";
      // 配置了独立章节接口则直接从接口抓，否则尝试从详情 JSON 提取章节
      let chapters: Chapter[] = [];
      if (detailRule?.chapterUrl) {
        chapters = await fetchChaptersFromUrl(source, idCode);
      } else {
        chapters = extractChaptersJson(json, source);
      }
      const rawCover = evalSelector(json, detailRule?.cover, { html: false });
      let cover = rawCover || undefined;
      if (detailRule?.coverTemplate && rawCover) {
        cover = detailRule.coverTemplate.replace(/\{idCode:\}/g, idCode).replace(/\{cover:\}/g, rawCover);
      }
      return {
        title,
        cover,
        author: evalSelector(json, detailRule?.author, { html: false }) || undefined,
        category: evalSelector(json, detailRule?.category, { html: false }) || undefined,
        status: evalSelector(json, detailRule?.status, { html: false }) || undefined,
        description: evalSelector(json, detailRule?.description, { html: false }) || undefined,
        updateTime: evalSelector(json, detailRule?.updateTime, { html: false }) || undefined,
        chapters,
      };
    }
  }

  const $ = cheerio.load(html);
  if (!detailRule) {
    return { title: idCode, chapters: [] };
  }
  let chapters: Chapter[] = [];
  if (detailRule.chapterUrl) {
    chapters = await fetchChaptersFromUrl(source, idCode);
  } else {
    chapters = extractChaptersHtml($, source);
  }
  return {
    title: evalSelector($.root(), detailRule.title, { $ }) || idCode,
    cover: evalSelector($.root(), detailRule.cover, { $ }) || undefined,
    author: evalSelector($.root(), detailRule.author, { $ }) || undefined,
    category: evalSelector($.root(), detailRule.category, { $ }) || undefined,
    status: evalSelector($.root(), detailRule.status, { $ }) || undefined,
    description: evalSelector($.root(), detailRule.description, { $ }) || undefined,
    updateTime: evalSelector($.root(), detailRule.updateTime, { $ }) || undefined,
    chapters,
  };
}

/** 从独立章节接口抓取章节列表（JSON） */
async function fetchChaptersFromUrl(source: Source, idCode: string): Promise<Chapter[]> {
  const url = fillUrl(source.detailRule!.chapterUrl!, { idCode }, source);
  const isPostReq = isPost(source, "Detail");
  const html = await fetchText(url, source, {
    method: isPostReq ? "POST" : "GET",
    body: isPostReq ? idCode : undefined,
    charset: charsetFlag(source, "Detail"),
  });
  if (!looksLikeJson(html)) return [];
  try {
    const json = JSON.parse(html);
    return extractChaptersJson(json, source);
  } catch {
    return [];
  }
}

function extractChaptersHtml($: cheerio.CheerioAPI, source: Source): Chapter[] {
  const cr = source.detailRule?.chapterRule;
  if (!cr?.item) return [];
  const items = $(cr.item).toArray();
  const out: Chapter[] = [];
  for (const el of items) {
    const item = $(el);
    const title = evalSelector(item, cr.title, { $ });
    if (!title) continue;
    const rawUrl = evalSelector(item, cr.url, { $ });
    if (!rawUrl) continue;
    // 相对 URL 转绝对
    const base = source.domain ? `https://${source.domain}/` : undefined;
    let url: string;
    try {
      url = base ? new URL(rawUrl, base).toString() : rawUrl;
    } catch {
      url = rawUrl;
    }
    out.push({
      id: rawUrl,
      title,
      url,
      datetime: evalSelector(item, cr.datetime, { $ }) || undefined,
    });
    // 单章节模式：只取第一个匹配（整本漫画一个章节，靠 next 链翻页）
    if (source.detailRule?.singleChapter) break;
  }
  return out;
}

function extractChaptersJson(json: unknown, source: Source): Chapter[] {
  const cr = source.detailRule?.chapterRule;
  if (!cr?.item) return [];
  const path = cr.itemJsonPath ?? "$";
  const items = jsonQuery(path, json);
  if (!Array.isArray(items)) return [];
  return items
    .map((it) => {
      const title = evalSelector(it, cr.title, { html: false });
      if (!title) return null;
      const rawUrl = evalSelector(it, cr.url, { html: false });
      if (!rawUrl) return null;
      const base = source.domain ? `https://${source.domain}/` : undefined;
      let url = rawUrl;
      try {
        url = base ? new URL(rawUrl, base).toString() : rawUrl;
      } catch {
        /* keep */
      }
      return {
        id: rawUrl,
        title,
        url,
        datetime: evalSelector(it, cr.datetime, { html: false }) || undefined,
      } as Chapter;
    })
    .filter((x): x is Chapter => x !== null);
}

/** 章节图片 */
export async function fetchGallery(source: Source, cidCode: string): Promise<GalleryData> {
  if (source.handler === "hitomi") {
    return fetchHitomiGallery(source, cidCode);
  }
  if (source.handler === "ehentai") {
    return fetchEhentaiGallery(source, cidCode);
  }
  const rule = source.galleryRule;
  if (!rule) return { images: [] };
  const template = source.galleryUrl ?? cidCode;
  const isPostReq = isPost(source, "Gallery");
  const html = await fetchText(
    fillUrl(template, { cidCode }, source),
    source,
    {
      method: isPostReq ? "POST" : "GET",
      body: isPostReq ? cidCode : undefined,
      charset: charsetFlag(source, "Gallery"),
    }
  );

  if (looksLikeJson(html)) {
    let json: unknown;
    try {
      json = JSON.parse(html);
    } catch {
      return { images: [] };
    }
    const path = rule.itemJsonPath ?? "$";
    let items = jsonQuery(path, json);
    if (!Array.isArray(items)) items = [];

    // baseUrl / hash（如 MangaDex at-home 结构）
    let baseUrl = "";
    if (rule.baseUrlJsonPath) {
      try {
        baseUrl = String(jsonQuery(rule.baseUrlJsonPath, json)[0] ?? "");
      } catch {
        /* ignore */
      }
    }
    let hash = "";
    if (rule.hashJsonPath) {
      try {
        hash = String(jsonQuery(rule.hashJsonPath, json)[0] ?? "");
      } catch {
        /* ignore */
      }
    }

    const images = items
      .map((it) => {
        const raw = evalSelector(it, rule.image, { html: false });
        if (!raw) return "";
        if (rule.imageUrlTemplate) {
          return rule.imageUrlTemplate
            .replace(/\{baseUrl:\}/g, baseUrl)
            .replace(/\{hash:\}/g, hash)
            .replace(/\{file:\}/g, raw);
        }
        return raw;
      })
      .filter(Boolean);
    return { images };
  }

  const $ = cheerio.load(html);
  const images: string[] = [];

  // nextSelector：沿分页链接逐页抓取（如 e-hentai 的 a#next）
  if (rule.nextSelector) {
    let currentUrl = fillUrl(template, { cidCode }, source); // 第一页
    let pageCount = 0;
    const MAX_PAGES = 200; // 安全上限
    const visited = new Set<string>(); // 防循环（部分站点末页 next 指向自己）
    while (currentUrl && pageCount < MAX_PAGES) {
      if (visited.has(currentUrl)) break; // 已抓过 → 末尾
      visited.add(currentUrl);
      const pageHtml = await fetchText(currentUrl, source, {
        method: isPostReq ? "POST" : "GET",
        body: isPostReq ? cidCode : undefined,
        charset: charsetFlag(source, "Gallery"),
      });
      const $page = cheerio.load(pageHtml);
      const imgs = $page(rule.item).toArray();
      if (imgs.length === 0) break;
      for (const el of imgs) {
        const item = $page(el);
        const img = evalSelector(item, rule.image, { $: $page });
        if (!img) continue;
        const base = source.domain ? `https://${source.domain}/` : undefined;
        try {
          images.push(base ? new URL(img, base).toString() : img);
        } catch {
          images.push(img);
        }
      }
      pageCount++;
      // 下一页
      const nextEl = $page(rule.nextSelector).first();
      const nextHref = nextEl.attr("href");
      if (!nextHref) break;
      const base = source.domain ? `https://${source.domain}/` : undefined;
      try {
        currentUrl = base ? new URL(nextHref, currentUrl).toString() : nextHref;
      } catch {
        break;
      }
    }
    return { images };
  }

  const items = $(rule.item).toArray();
  for (const el of items) {
    const item = $(el);
    const img = evalSelector(item, rule.image, { $ });
    if (!img) continue;
    const base = source.domain ? `https://${source.domain}/` : undefined;
    let abs = img;
    try {
      abs = base ? new URL(img, base).toString() : img;
    } catch {
      /* keep */
    }
    images.push(abs);
  }
  return { images };
}
