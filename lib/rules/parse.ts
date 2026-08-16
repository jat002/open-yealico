import type { Source } from "../types";

/**
 * 占位符解析：{page:start:increment} / {idCode:} / {cidCode:} / {keyword:}
 * 以及 {urlPath:n} {urlQuery:key} {urlHost} 等 URL 派生占位符
 */

const PAGE_RE = /\{page(?:Format)?:(-?\d+)(?::(-?\d+))?\}/g;
const SIMPLE_RE = /\{(idCode|cidCode|keyword|urlScheme|urlHost|urlPort|domain):?\}/g;
const URLPATH_RE = /\{urlPath:([*\-0-9]+)\}/g;
const URLQUERY_RE = /\{urlQuery:([^|}]+)(?:\|([^}]*))?\}/g;

/** 生成 `{page:}` 分页占位符正则片段，支持 start/increment */
function pagePlaceholderPattern(): RegExp {
  return PAGE_RE;
}

export interface PlaceholderContext {
  idCode?: string;
  cidCode?: string;
  keyword?: string;
  page?: number;
  /** 若设置，则忽略 page，使用 pageFormat 指定的页码映射（首版不启用，预留） */
  refUrl?: string; // 当前页面 URL，用于 urlPath/urlQuery 占位符
}

/**
 * 替换 URL 中的占位符
 * @param url 含占位符的模板
 * @param ctx 上下文
 * @param source 站点（用于 {domain:}）
 */
export function fillUrl(
  url: string,
  ctx: PlaceholderContext,
  source?: Pick<Source, "domain">
): string {
  let out = url;

  // 分页：{page:1} / {page:1:2}
  out = out.replace(PAGE_RE, (_m, start: string, inc?: string) => {
    const s = parseInt(start, 10);
    const i = inc ? parseInt(inc, 10) : 1;
    const p = ctx.page ?? s;
    return String(s + (p - s) * i);
  });

  // 简单占位符
  out = out.replace(SIMPLE_RE, (m, key: string) => {
    switch (key) {
      case "idCode":
        return ctx.idCode ?? "";
      case "cidCode":
        return ctx.cidCode ?? "";
      case "keyword":
        return encodeURIComponent(ctx.keyword ?? "");
      case "domain":
        return source?.domain ?? "";
      case "urlScheme":
        return refUrlParse(ctx.refUrl).scheme;
      case "urlHost":
        return refUrlParse(ctx.refUrl).host;
      case "urlPort":
        return refUrlParse(ctx.refUrl).port;
      default:
        return m;
    }
  });

  // {urlPath:n} / {urlPath:*} —— 相对当前页 URL
  out = out.replace(URLPATH_RE, (_m, spec: string) => {
    const r = refUrlParse(ctx.refUrl);
    const segs = r.path.split("/").filter(Boolean);
    if (spec === "*") return r.path;
    const idx = parseInt(spec, 10);
    if (idx < 0) {
      // 负索引：-1 最后一个
      return segs[segs.length + idx] ?? "";
    }
    return segs[idx] ?? "";
  });

  // {urlQuery:key|default} —— 取当前页 URL 的查询参数
  out = out.replace(URLQUERY_RE, (_m, key: string, def: string) => {
    const r = refUrlParse(ctx.refUrl);
    if (key === "*") {
      const pairs = Object.entries(r.query)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join("&");
      return pairs;
    }
    const v = r.query[key];
    return v !== undefined ? v : (def ?? "");
  });

  return out;
}

function refUrlParse(refUrl?: string): {
  scheme: string;
  host: string;
  port: string;
  path: string;
  query: Record<string, string>;
} {
  if (!refUrl) {
    return { scheme: "", host: "", port: "", path: "", query: {} };
  }
  try {
    const u = new URL(refUrl);
    const query: Record<string, string> = {};
    u.searchParams.forEach((v, k) => (query[k] = v));
    return {
      scheme: u.protocol.replace(":", ""),
      host: u.hostname,
      port: u.port || (u.protocol === "https:" ? "443" : "80"),
      path: u.pathname,
      query,
    };
  } catch {
    return { scheme: "", host: "", port: "", path: "", query: {} };
  }
}

/** 判断模板是否包含分页占位符 */
export function hasPaging(url: string): boolean {
  return PAGE_RE.test(url);
}

/** 分页占位符的起始页码 */
export function pageStart(url: string): number {
  const m = url.match(PAGE_RE);
  return m ? parseInt(m[1], 10) : 1;
}

export { pagePlaceholderPattern };
