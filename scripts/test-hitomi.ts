/**
 * hitomi 处理器自测：列表 → 详情 → 图片 URL 算法
 * 运行：npx tsx scripts/test-hitomi.ts
 */
import { DEFAULT_SOURCES } from "../lib/default-sources";
import { fetchList, fetchDetail, fetchGallery } from "../lib/rules/engine";
import { hitomiImageUrl } from "../lib/rules/hitomi";

async function main() {
  const source = DEFAULT_SOURCES.find((s) => s.id === "hitomi")!;
  console.log(`== ${source.name} ==\n`);

  // 1. 列表（第 1 页）
  console.log("--- 列表（第 1 页，25 条）---");
  const list = await fetchList(source, 1);
  console.log(`共 ${list.length} 条`);
  list.slice(0, 5).forEach((c, i) => {
    console.log(`  [${i + 1}] ${c.title.slice(0, 40)} | id=${c.idCode} | cover=${c.cover?.slice(0, 70)}…`);
  });

  if (list.length === 0) {
    console.log("❌ 列表为空");
    process.exit(1);
  }

  // 2. 详情
  const first = list[0];
  console.log(`\n--- 详情：${first.title.slice(0, 30)} (id=${first.idCode}) ---`);
  const detail = await fetchDetail(source, first.idCode);
  console.log(`标题：${detail.title.slice(0, 50)}`);
  console.log(`作者：${detail.author ?? "无"}`);
  console.log(`分类：${detail.category ?? "无"}`);
  console.log(`章节数：${detail.chapters.length}`);
  console.log(`章节标题：${detail.chapters[0]?.title.slice(0, 50)}`);
  console.log(`封面：${detail.cover?.slice(0, 80)}…`);

  // 3. 章节图片
  console.log("\n--- 章节图片 ---");
  const gallery = await fetchGallery(source, first.idCode);
  console.log(`共 ${gallery.images.length} 张`);
  gallery.images.slice(0, 3).forEach((img) => console.log(`  ${img.slice(0, 100)}…`));

  // 4. 图片 URL 算法直接验证
  console.log("\n--- 图片 URL 算法 ---");
  const testHash = "95357cb45fa68c6487c4404c99913e3a8ee922ed713d1bf04907e454f04cff55";
  const u = await hitomiImageUrl(testHash, { hasAvif: true });
  console.log(`hash 算法 URL：${u.slice(0, 100)}…`);

  console.log("\n✅ hitomi 全链路测试完成");
}

main().catch((e) => {
  console.error("❌ 测试失败：", e.message);
  process.exit(1);
});
