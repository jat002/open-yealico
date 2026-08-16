import { NextRequest, NextResponse } from "next/server";
import { fetchBuffer, FetchError } from "@/lib/rules/fetcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel serverless 抓取外部源需要更长超时

/**
 * 图片代理：绕过防盗链（补 Referer / UA / Cookie）
 * 用法：/api/img?url=<encoded>&ref=<encoded>&ua=mobile
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");
  const ref = req.nextUrl.searchParams.get("ref");
  const cookie = req.nextUrl.searchParams.get("cookie");
  if (!url) return new NextResponse("missing url", { status: 400 });

  try {
    const headers: Record<string, string> = {};
    if (ref) headers["Referer"] = ref;
    if (cookie) headers["Cookie"] = cookie;

    const { buffer, contentType } = await fetchBuffer(url, undefined, {
      headers,
      timeout: 25000,
    });
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (e) {
    if (e instanceof FetchError) {
      return new NextResponse(e.message, { status: e.status ?? 502 });
    }
    return new NextResponse("image fetch failed", { status: 502 });
  }
}
