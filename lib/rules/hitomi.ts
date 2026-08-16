import * as vm from "node:vm";
import type { Source, ComicItem, ComicDetail, Chapter, GalleryData } from "../types";
import { FetchError } from "./fetcher";

/**
 * hitomi.la 内置处理器
 *
 * hitomi 的数据结构特殊，无法用纯 JSON 规则表达：
 * - 列表：nozomi 二进制索引（每 gallery id 4 字节大端），用 HTTP Range 分页
 * - 详情：`galleries/{id}.js` 返回 `var galleryinfo = {...}`（JS 赋值）
 * - 图片：URL 需运行时从 gg.js 动态获取 `b`（随机种子）与 `m`（hash→子域映射）
 *
 * 该处理器的算法与 hitomi 前端（reader.js / galleryblock.js / common.js）保持一致。
 */

const DOMAIN = "gold-usergeneratedcontent.net";
const CDN = `ltn.${DOMAIN}`;

let ggCache: { b: string; map: Map<number, number>; fetchedAt: number } | null = null;
const GG_TTL = 60 * 60 * 1000; // gg.js 缓存 1 小时

/** 解析 hash 尾部 3 字符反转后的十进制数（gg.s） */
function hashIndex(hash: string): number {
  // gg.s: /(..)(.)$/.exec(hash) → m[2]+m[1] 反转 → parseInt(,16)
  const m = /(..)(.)$/.exec(hash);
  if (!m) return 0;
  return parseInt(m[2] + m[1], 16);
}

/** 解析 hash 用于子域名计算的 g 值（subdomain_from_url 的正则） */
function hashG(hash: string): number {
  // /\/[0-9a-f]{61}([0-9a-f]{2})([0-9a-f])/ 匹配完整 hash：前 61 位 + 2 位 + 1 位
  const m = /[0-9a-f]{61}([0-9a-f]{2})([0-9a-f])/.exec(hash);
  if (!m) return 0;
  return parseInt(m[2] + m[1], 16);
}

/** 获取并解析 gg.js（带缓存） */
async function getGg(): Promise<{ b: string; map: Map<number, number> }> {
  if (ggCache && Date.now() - ggCache.fetchedAt < GG_TTL) {
    return ggCache;
  }
  const res = await fetch(`https://${CDN}/gg.js`, {
    headers: { "User-Agent": "Mozilla/5.0", Referer: "https://hitomi.la/" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new FetchError(`gg.js 获取失败 HTTP ${res.status}`);
  }
  const code = await res.text();
  const ctx: Record<string, unknown> = { console };
  vm.createContext(ctx);
  // gg.js 是 sloppy mode 直接赋值 gg = {...}，需先声明
  vm.runInContext("var gg;", ctx);
  vm.runInContext(code, ctx);
  const gg = ctx.gg as { b: string; m: (g: number) => number };
  const map = new Map<number, number>();
  // 解析 m 函数中的 case → o = N 映射（从源码提取，保证与执行一致）
  const mBody = code.slice(code.indexOf("m: function"));
  const mEnd = mBody.indexOf("s: function");
  const mSrc = mBody.slice(0, mEnd);
  let current: number[] = [];
  const caseRe = /case\s+(\d+)\s*:/g;
  const assignRe = /o\s*=\s*(\d+)\s*;/g;
  let lastIdx = 0;
  const assignPositions: { idx: number; val: number }[] = [];
  let a: RegExpExecArray | null;
  while ((a = assignRe.exec(mSrc))) {
    assignPositions.push({ idx: a.index, val: parseInt(a[1], 10) });
  }
  assignPositions.sort((x, y) => x.idx - y.idx);
  let casePos = 0;
  const caseHits: { idx: number; val: number }[] = [];
  while ((a = caseRe.exec(mSrc))) {
    caseHits.push({ idx: a.index, val: parseInt(a[1], 10) });
  }
  // 每个赋值前的 case 归该赋值
  for (const ap of assignPositions) {
    for (const ch of caseHits) {
      if (ch.idx < ap.idx) {
        map.set(ch.val, ap.val);
      }
    }
  }
  // 兜底：直接用执行出的函数验证（可信）
  if (map.size === 0) {
    // 退化为用 gg.m 函数本体逐个测试不现实，抛出错误
    throw new FetchError("gg.js 映射解析失败");
  }
  ggCache = { b: gg.b, map, fetchedAt: Date.now() };
  return ggCache;
}

/** 计算图片完整 URL（与 hitomi url_from_hash 一致） */
export async function hitomiImageUrl(
  hash: string,
  opts?: { ext?: string; hasAvif?: boolean; hasWebp?: boolean }
): Promise<string> {
  const gg = await getGg();
  const g = hashG(hash);
  const sub = "a" + (1 + (gg.map.get(g) ?? 0));
  const ext = opts?.ext ?? (opts?.hasAvif ? "avif" : opts?.hasWebp ? "webp" : "jpg");
  return `https://${sub}.${DOMAIN}/${gg.b}${hashIndex(hash)}/${hash}.${ext}`;
}

/** 抓取 nozomi 索引，返回 gallery id 数组（分页：每页 25 个） */
async function fetchNozomi(source: Source, page: number): Promise<number[]> {
  const lang = source.hitomiLanguage ?? "all";
  const url = `https://${CDN}/index-${lang}.nozomi`;
  const perPage = 25;
  const start = (page - 1) * perPage * 4;
  const end = start + perPage * 4 - 1;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0",
      Referer: "https://hitomi.la/",
      Range: `bytes=${start}-${end}`,
    },
    cache: "no-store",
  });
  if (!res.ok && res.status !== 206) {
    throw new FetchError(`nozomi 索引获取失败 HTTP ${res.status}（${url}）`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const ids: number[] = [];
  for (let i = 0; i + 4 <= buf.length; i += 4) {
    ids.push(buf.readInt32BE(i));
  }
  return ids.filter((id) => id > 0);
}

/** 抓取 gallery 元数据（galleries/{id}.js → var galleryinfo = {...}） */
async function fetchGalleryInfo(id: number): Promise<Record<string, unknown>> {
  const url = `https://${CDN}/galleries/${id}.js`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0", Referer: "https://hitomi.la/" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new FetchError(`gallery ${id} 元数据获取失败 HTTP ${res.status}`);
  }
  const text = await res.text();
  // 去掉前缀 var galleryinfo = 和结尾分号（避免 /s 标志）
  let body = text.trim();
  body = body.replace(/^var galleryinfo\s*=\s*/, "");
  body = body.replace(/;\s*$/, "");
  try {
    return JSON.parse(body);
  } catch {
    // 元数据可能被多行内容包裹，尝试截取首个 { 到最后一个 }
    const start = body.indexOf("{");
    const end = body.lastIndexOf("}");
    if (start < 0 || end <= start) throw new FetchError(`gallery ${id} 元数据解析失败`);
    return JSON.parse(body.slice(start, end + 1));
  }}

/** 列表 */
export async function fetchHitomiList(source: Source, page: number): Promise<ComicItem[]> {
  const ids = await fetchNozomi(source, page);
  return listFromIds(ids, source);
}

/**
 * 搜索：搜索词 → 建议 API 匹配 tag → 该 tag 的 nozomi 索引 → gallery 列表
 *
 * hitomi 的搜索基于 tagindex 建议接口（tagindex.hitomi.la/global/{字符}/...json），
 * 返回匹配的 tag 名称与命名空间（series/artist/character/tag 等）。
 * 每个 tag 对应一个 nozomi 索引文件：/{ns}/{tag}-{language}.nozomi（与列表同格式）。
 */
export async function searchHitomi(source: Source, keyword: string, page: number): Promise<ComicItem[]> {
  if (!keyword.trim()) return [];
  const lang = source.hitomiLanguage ?? "all";
  // 1. 建议 API：按字符拆路径
  const encoded = keyword
    .trim()
    .split("")
    .map((c) => c.toLowerCase())
    .map((c) => c.replace(/[ \/\.]/g, (m) => (m === " " ? "_" : m === "/" ? "slash" : "dot")))
    .join("/");
  const sugRes = await fetch(`https://tagindex.hitomi.la/global/${encoded}.json`, {
    headers: { "User-Agent": "Mozilla/5.0", Referer: "https://hitomi.la/" },
    cache: "no-store",
  });
  if (!sugRes.ok) {
    throw new FetchError(`hitomi 搜索建议获取失败 HTTP ${sugRes.status}`);
  }
  const suggestions = (await sugRes.json()) as Array<[string, number, string]>;
  if (!Array.isArray(suggestions) || suggestions.length === 0) {
    return [];
  }

  // 2. 选第一个建议，构造该 tag 的 nozomi 索引 URL
  // 注意：nozomi 文件里 tag 名保留原始空格（URL 编码 %20），不是下划线！
  const [tagName, , ns] = suggestions[0];
  const tagEncoded = encodeURIComponent(tagName);
  const base = `https://${CDN}/${ns}/${tagEncoded}-${lang}.nozomi`;
  const perPage = 25;
  const start = (page - 1) * perPage * 4;
  const end = start + perPage * 4 - 1;
  const res = await fetch(base, {
    headers: {
      "User-Agent": "Mozilla/5.0",
      Referer: "https://hitomi.la/",
      Range: `bytes=${start}-${end}`,
    },
    cache: "no-store",
  });
  if (!res.ok && res.status !== 206) {
    // 部分命名空间（language/global 等）无独立 nozomi 索引，
    // 依次尝试其余建议，找不到则返回空
    for (const [altName, , altNs] of suggestions.slice(1)) {
      const altEncoded = encodeURIComponent(altName);
      const altBase = `https://${CDN}/${altNs}/${altEncoded}-${lang}.nozomi`;
      const altRes = await fetch(altBase, {
        headers: {
          "User-Agent": "Mozilla/5.0",
          Referer: "https://hitomi.la/",
          Range: `bytes=${start}-${end}`,
        },
        cache: "no-store",
      });
      if (altRes.ok || altRes.status === 206) {
        const buf = Buffer.from(await altRes.arrayBuffer());
        const ids: number[] = [];
        for (let i = 0; i + 4 <= buf.length; i += 4) {
          const id = buf.readInt32BE(i);
          if (id > 0) ids.push(id);
        }
        return listFromIds(ids, source);
      }
    }
    return [];
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const ids: number[] = [];
  for (let i = 0; i + 4 <= buf.length; i += 4) {
    const id = buf.readInt32BE(i);
    if (id > 0) ids.push(id);
  }
  return listFromIds(ids, source);
}

/** 由 gallery id 列表构建 ComicItem（复用列表逻辑） */
async function listFromIds(ids: number[], source: Source): Promise<ComicItem[]> {
  const items: ComicItem[] = [];
  const infos = await mapLimit(ids, 3, (id) => fetchGalleryInfo(id));
  for (const r of infos) {
    if (!r) continue;
    const g = r;
    const id = g.id as number;
    const title = (g.title as string) ?? `#${id}`;
    const files = (g.files as Array<{ hash: string; hasavif?: number; haswebp?: number }>) ?? [];
    const coverFile = files[0];
    items.push({
      title,
      idCode: String(id),
      cover: coverFile?.hash
        ? await hitomiImageUrl(coverFile.hash, { hasAvif: !!coverFile.hasavif, hasWebp: !!coverFile.haswebp })
        : undefined,
      author: ((g.artists as Array<{ artist: string }>) ?? []).map((a) => a.artist).join(", ") || undefined,
      category: (g.type as string) ?? undefined,
    });
  }
  return items;
}

/** 并发受限的 map（失败项返回 null，不中断整体） */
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

/** 详情：gallery 元数据（hitomi 无章节概念，整个 gallery 即一个章节） */
export async function fetchHitomiDetail(source: Source, idCode: string): Promise<ComicDetail> {
  const id = parseInt(idCode, 10);
  const g = await fetchGalleryInfo(id);
  const files = (g.files as Array<{ hash: string; name: string; hasavif?: number; haswebp?: number }>) ?? [];
  const title = (g.title as string) ?? `#${id}`;
  const tags = (g.tags as Array<{ tag: string }>) ?? [];
  const artists = (g.artists as Array<{ artist: string }>) ?? [];
  const galleryUrl = `https://hitomi.la/galleries/${id}.html`;
  const chapter: Chapter = {
    id: String(id),
    title: `${title}（${files.length} 页）`,
    url: galleryUrl,
    datetime: (g.date as string) ?? undefined,
  };
  const coverFile = files[0];
  return {
    title,
    cover: coverFile?.hash
      ? await hitomiImageUrl(coverFile.hash, { hasAvif: !!coverFile.hasavif, hasWebp: !!coverFile.haswebp })
      : undefined,
    author: artists.map((a) => a.artist).join(", ") || undefined,
    category: (g.type as string) ?? undefined,
    status: undefined,
    description: [
      g.japanese_title ? `日文标题：${g.japanese_title}` : "",
      tags.map((t) => t.tag).join(" / "),
    ]
      .filter(Boolean)
      .join("\n") || undefined,
    updateTime: (g.date as string) ?? undefined,
    chapters: [chapter],
  };
}

/** 章节图片 */
export async function fetchHitomiGallery(source: Source, cidCode: string): Promise<GalleryData> {
  const id = parseInt(cidCode, 10);
  const g = await fetchGalleryInfo(id);
  const files = (g.files as Array<{ hash: string; name: string; hasavif?: number; haswebp?: number }>) ?? [];
  // hitomiImageUrl 内部走 gg.js 缓存，无并发风险，直接顺序算
  const images: string[] = [];
  for (const f of files) {
    images.push(await hitomiImageUrl(f.hash, { hasAvif: !!f.hasavif, hasWebp: !!f.haswebp }));
  }
  return { images, title: (g.title as string) ?? undefined };
}
