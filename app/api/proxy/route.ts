import { NextRequest, NextResponse } from "next/server";
import { fetchText, FetchError } from "@/lib/rules/fetcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel serverless 抓取外部源需要更长超时

/**
 * 通用抓取代理（供调试/高级规则使用）
 * POST /api/proxy  body: { url, headers?, method?, body?, charset? }
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      url: string;
      headers?: Record<string, string>;
      method?: "GET" | "POST";
      body?: string;
      charset?: string;
    };
    if (!body.url) return NextResponse.json({ error: "缺少 url" }, { status: 400 });
    const text = await fetchText(body.url, undefined, {
      method: body.method ?? "GET",
      body: body.body,
      headers: body.headers,
      charset: body.charset,
      timeout: 20000,
    });
    return NextResponse.json({ ok: true, length: text.length, text: text.slice(0, 5000) });
  } catch (e) {
    if (e instanceof FetchError) {
      return NextResponse.json({ error: e.message }, { status: e.status ?? 502 });
    }
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
