/**
 * 规则引擎自测：用内置 MangaDex 示例源跑通 列表→详情→章节→图片 全链路
 * 运行：npm run test:engine
 */
import { DEFAULT_SOURCES } from "../lib/default-sources";
import { fetchList, fetchDetail, fetchGallery } from "../lib/rules/engine";

async function main() {
  const source = DEFAULT_SOURCES.find((s) => s.id === "mangadex")!;
  console.log(`== 源：${source.name} ==\n`);

  // 1. 列表
  console.log("--- 列表（第 1 页）---");
  const list = await fetchList(source, 1);
  console.log(`共 ${list.length} 条`);
  list.slice(0, 3).forEach((c, i) => {
    console.log(`  [${i + 1}] ${c.title} | cover=${c.cover?.slice(0, 60)} | id=${c.idCode.slice(0, 12)}…`);
  });

  // 2. 搜索
  console.log("\n--- 搜索 '火影' ---");
  const hits = await fetchList(source, 1, "naruto");
  console.log(`共 ${hits.length} 条，第一条：${hits[0]?.title}`);

  // 3. 详情 + 章节
  const first = list[0];
  console.log(`\n--- 详情：${first.title} ---`);
  const detail = await fetchDetail(source, first.idCode);
  console.log(`标题：${detail.title}`);
  console.log(`简介：${(detail.description ?? "").slice(0, 50)}…`);
  console.log(`章节数：${detail.chapters.length}`);
  detail.chapters.slice(0, 3).forEach((ch) => console.log(`  ${ch.title} | ${ch.url.slice(0, 60)}…`));

  // 4. 章节图片
  const ch = detail.chapters[0];
  console.log(`\n--- 章节图片：${ch.title} ---`);
  const gallery = await fetchGallery(source, ch.url.split("/").pop()!);
  console.log(`共 ${gallery.images.length} 张`);
  gallery.images.slice(0, 2).forEach((img) => console.log(`  ${img.slice(0, 90)}…`));

  console.log("\n✅ 全链路测试完成");
}

main().catch((e) => {
  console.error("❌ 测试失败：", e);
  process.exit(1);
});
