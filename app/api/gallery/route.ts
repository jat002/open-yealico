import { NextRequest, NextResponse } from "next/server";
import type { Source } from "@/lib/types";
import { fetchGallery } from "@/lib/rules/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel serverless 抓取外部源需要更长超时

/** 抓取章节图片列表 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { source: Source; cidCode: string };
    const { source, cidCode } = body;
    if (!source?.id || !cidCode) {
      return NextResponse.json({ error: "缺少 source 或 cidCode" }, { status: 400 });
    }
    const gallery = await fetchGallery(source, cidCode);
    if (gallery.images.length === 0) {
      return NextResponse.json({ error: "未提取到图片，请检查 galleryRule 配置" }, { status: 422 });
    }
    return NextResponse.json({ gallery });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "未知错误";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
