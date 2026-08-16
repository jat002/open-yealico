import iconv from "iconv-lite";
import type { Source } from "../types";

/**
 * 抓取器：带 UA / Referer / Cookie / 编码处理
 * 支持 GET / POST（flags 含 postSearch 等）
 */

export interface FetchOptions {
  method?: "GET" | "POST";
  /** POST body（表单或 JSON 字符串） */
  body?: string;
  /** 附加请求头 */
  headers?: Record<string, string>;
  /** 目标编码，如 gbk / big5；缺省自动从 content-type 推断，否则 utf-8 */
  charset?: string;
  /** 超时 ms */
  timeout?: number;
  /** 重定向时保留 headers（部分站重定向后掉 Referer 会 403） */
  redirect?: "follow" | "manual" | "error";
}

const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1";

export class FetchError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

/** 组装请求头：默认 + 站点 headers + flags 派生 */
function buildHeaders(
  source: Pick<Source, "domain" | "flags" | "headers" | "cookies"> | undefined,
  extra?: Record<string, string>
) {
  const h: Record<string, string> = {};
  if (!source || source.flags?.includes("userAgentMobile")) {
    h["User-Agent"] = MOBILE_UA;
  } else {
    h["User-Agent"] = DEFAULT_UA;
  }
  if (source?.domain) {
    const proto = source.flags?.includes("forceHttp") ? "http" : "https";
    h["Referer"] = `${proto}://${source.domain}/`;
  }
  if (source?.headers) {
    for (const [k, v] of Object.entries(source.headers)) h[k] = v;
  }
  if (source?.cookies) h["Cookie"] = source.cookies;
  if (extra) {
    for (const [k, v] of Object.entries(extra)) h[k] = v;
  }
  return h;
}

/**
 * 抓取 URL 并返回解码后的文本
 */
export async function fetchText(
  url: string,
  source?: Pick<Source, "domain" | "flags" | "headers" | "cookies">,
  opts: FetchOptions = {}
): Promise<string> {
  const headers = buildHeaders(source, opts.headers);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout ?? 20000);

  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? "GET",
      headers,
      body: opts.method === "POST" ? opts.body : undefined,
      signal: ctrl.signal,
      redirect: opts.redirect ?? "follow",
    });
  } catch (e) {
    clearTimeout(timer);
    const msg = e instanceof Error && e.name === "AbortError" ? `请求超时：${url}` : `请求失败：${url}（${(e as Error).message}）`;
    throw new FetchError(msg);
  }
  clearTimeout(timer);

  if (!res.ok) {
    throw new FetchError(`HTTP ${res.status}：${url}`, res.status);
  }

  const buf = Buffer.from(await res.arrayBuffer());

  // 编码推断优先级：显式 charset > content-type header > 页面 meta > utf-8
  let charset = opts.charset;
  if (!charset) {
    const ct = res.headers.get("content-type") ?? "";
    const m = /charset=([\w-]+)/i.exec(ct);
    if (m) charset = m[1].toLowerCase();
  }
  if (!charset) {
    const sniff = buf.toString("utf-8", 0, Math.min(buf.length, 4096));
    const m = /charset=["']?([\w-]+)/i.exec(sniff);
    if (m) charset = m[1].toLowerCase();
  }

  // 常见别名
  const map: Record<string, string> = {
    gb2312: "gbk",
    "gb-2312": "gbk",
    gb_2312: "gbk",
    cp936: "gbk",
    big5: "big5",
    "big-5": "big5",
    utf8: "utf-8",
    "utf8mb4": "utf-8",
    latin1: "latin1",
    iso88591: "latin1",
  };
  const norm = (charset ?? "utf-8").toLowerCase().trim();
  const target = map[norm] ?? norm;

  if (iconv.encodingExists(target)) {
    return iconv.decode(buf, target);
  }
  // 未知编码回退 utf-8
  return buf.toString("utf-8");
}

/** 抓取二进制（图片代理用） */
export async function fetchBuffer(
  url: string,
  source?: Pick<Source, "domain" | "flags" | "headers" | "cookies">,
  opts: FetchOptions = {}
): Promise<{ buffer: Buffer; contentType: string }> {
  const headers = buildHeaders(source, opts.headers);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout ?? 20000);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers,
      signal: ctrl.signal,
      redirect: "follow",
    });
    if (!res.ok) throw new FetchError(`HTTP ${res.status}：${url}`, res.status);
    const buffer = Buffer.from(await res.arrayBuffer());
    return {
      buffer,
      contentType: res.headers.get("content-type") ?? "image/jpeg",
    };
  } finally {
    clearTimeout(timer);
  }
}
