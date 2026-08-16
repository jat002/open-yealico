import { NextRequest, NextResponse } from "next/server";
import type { Source } from "@/lib/types";
import { fetchList } from "@/lib/rules/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel serverless 抓取外部源需要更长超时

/** 抓取漫画列表或搜索结果 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      source: Source;
      page?: number;
      keyword?: string;
    };
    const { source, page = 1, keyword } = body;
    // 内置处理器不需要 listRule.item
    if (!source?.id || !source?.indexUrl || (!source.handler && !source?.listRule?.item)) {
      return NextResponse.json({ error: "源配置不完整（缺少 id/indexUrl/listRule.item）" }, { status: 400 });
    }
    const list = await fetchList(source, page, keyword);
    return NextResponse.json({ list });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "未知错误";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
