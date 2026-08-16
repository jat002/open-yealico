import { NextRequest, NextResponse } from "next/server";
import type { Source } from "@/lib/types";
import { fetchList, fetchDetail } from "@/lib/rules/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel serverless 抓取外部源需要更长超时

/** 规则测试：依次尝试 list → detail，返回各步结果摘要 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { source: Source };
    const source = body.source;
    if (!source?.id || !source?.indexUrl || (!source.handler && !source?.listRule?.item)) {
      return NextResponse.json({ error: "源配置不完整（缺少 id/indexUrl/listRule.item）" }, { status: 400 });
    }

    const report: Record<string, unknown> = { source: source.name };

    // 1. 列表
    try {
      const list = await fetchList(source, 1);
      report.list = {
        ok: list.length > 0,
        count: list.length,
        sample: list.slice(0, 3),
      };
    } catch (e) {
      report.list = { ok: false, error: (e as Error).message };
    }

    // 2. 详情（若有）
    const sampleItems = (report.list as { sample?: { idCode?: string }[] }).sample ?? [];
    if (source.detailUrl && source.detailRule) {
      const firstId = sampleItems[0]?.idCode;
      if (firstId) {
        try {
          const detail = await fetchDetail(source, firstId);
          report.detail = {
            ok: detail.chapters.length > 0 || !!detail.title,
            title: detail.title,
            chapterCount: detail.chapters.length,
            sampleChapters: detail.chapters.slice(0, 3).map((c) => c.title),
          };
        } catch (e) {
          report.detail = { ok: false, error: (e as Error).message };
        }
      } else {
        report.detail = { ok: false, error: "列表未提取到 idCode，跳过详情测试" };
      }
    }

    // 3. 章节图片（仅在配置了 galleryUrl/galleryRule 且详情有章节时尝试）
    if (source.galleryUrl && source.galleryRule) {
      const detail = report.detail as { sampleChapters?: string[] } | undefined;
      report.gallery = {
        ok: true,
        note: "图片抓取请在阅读器中实测（需要从详情进入章节页）",
        firstChapter: detail?.sampleChapters?.[0],
      };
    }

    return NextResponse.json({ report });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "未知错误";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
