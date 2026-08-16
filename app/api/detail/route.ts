import { NextRequest, NextResponse } from "next/server";
import type { Source } from "@/lib/types";
import { fetchDetail } from "@/lib/rules/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel serverless 抓取外部源需要更长超时

/** 抓取漫画详情 + 章节列表 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { source: Source; idCode: string };
    const { source, idCode } = body;
    if (!source?.id || !idCode) {
      return NextResponse.json({ error: "缺少 source 或 idCode" }, { status: 400 });
    }
    // 内置处理器（如 hitomi）不需要 detailUrl/detailRule
    if (!source.handler && !source.detailUrl && !source.detailRule) {
      return NextResponse.json({ error: "该源未配置 detailUrl/detailRule，无法抓取详情" }, { status: 400 });
    }
    const detail = await fetchDetail(source, idCode);
    return NextResponse.json({ detail });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "未知错误";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
