import { DEFAULT_SOURCES } from "../lib/default-sources";
import { fetchList, fetchDetail, fetchGallery } from "../lib/rules/engine";

async function main() {
  const source = DEFAULT_SOURCES.find((s) => s.id === "e-hentai")!;
  console.log(`== ${source.name} ==\n`);

  console.log("--- 列表（第 1 页）---");
  const list = await fetchList(source, 1);
  console.log(`共 ${list.length} 条`);
  list.slice(0, 3).forEach((c, i) => console.log(`  [${i + 1}] ${c.title.slice(0, 35)} | ${c.idCode.slice(0, 50)}…`));

  console.log("\n--- 搜索 naruto ---");
  const hits = await fetchList(source, 1, "naruto");
  console.log(`共 ${hits.length} 条，第1条: ${hits[0]?.title.slice(0, 30)}`);

  const first = list[0];
  console.log(`\n--- 详情：${first.title.slice(0, 25)} ---`);
  const t0 = Date.now();
  const detail = await fetchDetail(source, first.idCode);
  console.log(`标题: ${detail.title.slice(0, 30)} | 章节: ${detail.chapters.length} | 耗时 ${Date.now() - t0}ms`);

  console.log("\n--- 章节图片（并发抓取）---");
  const t1 = Date.now();
  const gallery = await fetchGallery(source, first.idCode);
  console.log(`共 ${gallery.images.length} 张 | 耗时 ${Date.now() - t1}ms`);
  gallery.images.slice(0, 2).forEach((img) => console.log(`  ${img.slice(0, 80)}…`));

  console.log("\n✅ e-hentai 全链路测试完成");
}
main().catch((e) => console.error("❌ FAIL:", e.message));
