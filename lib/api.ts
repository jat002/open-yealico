import type { Source, ComicItem, ComicDetail, GalleryData } from "./types";

/**
 * 前端 API 客户端：所有抓取都走后端代理
 */

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? `请求失败 (${res.status})`);
  }
  return data as T;
}

export async function fetchList(source: Source, page: number, keyword?: string): Promise<ComicItem[]> {
  const data = await post<{ list: ComicItem[] }>("/api/list", { source, page, keyword });
  return data.list;
}

export async function fetchDetail(source: Source, idCode: string): Promise<ComicDetail> {
  const data = await post<{ detail: ComicDetail }>("/api/detail", { source, idCode });
  return data.detail;
}

export async function fetchGallery(source: Source, cidCode: string): Promise<GalleryData> {
  const data = await post<{ gallery: GalleryData }>("/api/gallery", { source, cidCode });
  return data.gallery;
}

export async function testRule(source: Source): Promise<Record<string, unknown>> {
  const data = await post<{ report: Record<string, unknown> }>("/api/test", { source });
  return data.report;
}

/**
 * 图片 URL 代理：补 Referer / UA 绕过防盗链
 * @param url 原始图片地址
 * @param source 站点（用于 Referer）
 */
export function imgProxy(url: string, source?: Pick<Source, "domain" | "headers">): string {
  if (!url) return "";
  const q = new URLSearchParams({ url });
  if (source?.domain) {
    q.set("ref", `https://${source.domain}/`);
  }
  // 站点 headers 里的 Referer 优先
  const ref = source?.headers?.Referer ?? source?.headers?.referer;
  if (ref) q.set("ref", ref);
  return `/api/img?${q.toString()}`;
}

/** 从详情 URL 中提取 idCode（用于阅读器返回详情） */
export function extractIdCode(detailUrl: string, domain: string): string {
  // 兼容：若 detailUrl 直接包含 {idCode:}，无法从 URL 反推，返回空
  return "";
}
