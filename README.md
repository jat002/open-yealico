# Yealico Web — 网页版漫画阅读器

仿照 **Yealico**（iOS 漫画阅读器）开发的网页版：用户可以自行添加漫画源（JSON 规则），浏览、搜索、收藏并阅读漫画。

## 功能

- **源管理**：添加/编辑/删除漫画源，支持 JSON 编辑器 + 表单模式，内置"测试规则"工具
- **漫画浏览**：按源浏览漫画列表（分页），关键字搜索
- **阅读器**：翻页 / 滚动两种模式，键盘 ←/→ 翻页，自动记住阅读进度（续读）
- **书架与历史**：收藏书架、最近阅读，数据保存在浏览器 localStorage（可导出/导入备份）
- **内置示例源**：MangaDex（JSON API 源，开箱即用）+ Hitomi.la（内置处理器）+ HTML 源格式模板

## 内置处理器（Hitomi.la）

部分站点数据结构特殊（二进制索引、动态 hash 算法），无法用纯 JSON 规则表达。引擎支持 `handler` 字段指定内置处理器，当前内置 **hitomi**：

- **列表**：官方 nozomi 二进制索引（HTTP Range 分页）
- **详情**：`galleries/{id}.js` 元数据
- **图片**：运行时从 gg.js 动态解析 hash 算法（子域 + 路径），支持 avif/webp/jpg 自动选择
- **语言**：通过 `hitomiLanguage` 字段切换（`all` / `chinese` / `english` / `japanese` 等），默认 all

```jsonc
{
  "id": "hitomi",
  "name": "Hitomi.la",
  "domain": "hitomi.la",
  "handler": "hitomi",
  "hitomiLanguage": "chinese",
  "indexUrl": "https://hitomi.la/",
  "listRule": { "item": "" }
}
```

## 快速开始

```bash
npm install
npm run dev
# 打开 http://localhost:3000
```

生产模式：

```bash
npm run build && npm start
```

首次打开首页会自动导入内置示例源。直接点"浏览"→ 选择 MangaDex → 即可看漫画。

## 规则格式（兼容 Yealico 风格）

在"源管理"里可查看完整的格式速览。核心概念：

- **URL 占位符**：`{page:1}`（分页）、`{idCode:}`（漫画 ID）、`{cidCode:}`（章节 ID）、`{keyword:}`（搜索词）
- **Selector 五要素**：`selector`（CSS 或 JSONPath）、`function`（text/html/attr/replace）、`param`、`regex`、`replacement`
- **三层规则**：`listRule`（列表页→漫画）、`detailRule`（详情页→章节）、`galleryRule`（章节页→图片）
- **JSON 源扩展**：`itemJsonPath`、`coverTemplate`、`imageUrlTemplate`、`chapterUrl`（独立章节接口）、`baseUrlJsonPath`/`hashJsonPath`

```jsonc
{
  "name": "示例源",
  "domain": "www.example.com",
  "indexUrl": "https://www.example.com/list/{page:1}",
  "searchUrl": "https://www.example.com/search?q={keyword:}",
  "detailUrl": "https://www.example.com/comic/{idCode:}",
  "galleryUrl": "https://www.example.com/chapter/{cidCode:}",
  "listRule": {
    "item": "ul.list li",
    "title": { "selector": "a", "function": "text" },
    "cover": { "selector": "img", "function": "attr", "param": "data-src" },
    "idCode": { "selector": "a", "function": "attr", "param": "href", "regex": "comic/([^/]+)", "replacement": "$1" }
  },
  "detailRule": {
    "chapterRule": {
      "item": "ul.chapters a",
      "title": { "selector": "this", "function": "text" },
      "url": { "selector": "this", "function": "attr", "param": "href" }
    }
  },
  "galleryRule": {
    "item": ".imgs img",
    "image": { "selector": "this", "function": "attr", "param": "data-src" }
  }
}
```

## 技术架构

- **Next.js 14 App Router + TypeScript + Tailwind CSS**
- 后端 API 路由做抓取代理（绕过 CORS、补 Referer/UA 防盗链、GBK/Big5 编码转换）
- **cheerio**（CSS 选择器）+ **jsonpath-plus**（JSONPath）+ **iconv-lite**（编码）
- 数据存 localStorage（`lib/store.ts`，带版本号与导入/导出）

```
app/           页面 + API 路由
lib/
  rules/       规则引擎（parse/selector/fetcher/engine）
  types.ts     规则类型定义
  store.ts     localStorage 封装
  api.ts       前端 API 客户端
components/    通用组件
scripts/       规则引擎自测（npm run test:engine）
```

## 注意事项

- 漫画站反爬/改版会导致规则失效（Yealico 同理）。应用提供"测试规则"工具便于排障，规则由用户自建。
- 图片防盗链通过后端代理补 Referer/UA 缓解；部分站点需登录/cookie（`flags` 预留 `loginRequired`）。
- 部署到 Vercel 有 10s 函数超时限制，本地/自托管体验最佳。
- 仅聚合用户自配的公开数据源，应用本身不含任何内容。
