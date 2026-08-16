import type { Source } from "./types";

/**
 * 内置示例源。
 * 1. MangaDex —— 官方开放 JSON API，规则演示 JSONPath + 模板拼接，开箱即用
 * 2. HTML 模板 —— 通用 HTML 源格式模板（标注需按真实站点修改）
 */

export const DEFAULT_SOURCES: Source[] = [
  {
    id: "e-hentai",
    name: "E-Hentai（内置处理器）",
    domain: "e-hentai.org",
    displayMode: "grid",
    handler: "ehentai",
    indexUrl: "https://e-hentai.org/?page={page:1}",
    searchUrl: "https://e-hentai.org/?f_search={keyword:}&page={page:1}",
    listRule: { item: "table.itg tr" },
    headers: { Referer: "https://e-hentai.org/" },
    note: "内置处理器：详情分页收集图片页 + 并发抓取原图。\n支持关键字搜索（f_search）。",
    builtin: true,
  },
  {
    id: "hitomi",
    name: "Hitomi.la（内置处理器·全语言）",
    domain: "hitomi.la",
    displayMode: "grid",
    handler: "hitomi",
    hitomiLanguage: "all",
    indexUrl: "https://hitomi.la/",
    listRule: { item: "" },
    headers: { Referer: "https://hitomi.la/" },
    note: "内置处理器：使用 hitomi 官方 nozomi 索引与 gallery 元数据。\n语言可在源管理里改为 chinese / english 等（hitomiLanguage 字段）。",
    builtin: true,
  },
  {
    id: "mangadex",
    name: "MangaDex（示例·JSON 源）",
    domain: "mangadex.org",
    displayMode: "grid",
    headers: { Accept: "application/json" },
    flags: [],
    indexUrl:
      "https://api.mangadex.org/manga?limit=20&offset={page:0:20}&availableTranslatedLanguage[]=zh&order[latestUploadedChapter]=desc&includes[]=cover_art&includes[]=author",
    searchUrl:
      "https://api.mangadex.org/manga?title={keyword:}&limit=20&offset=0&includes[]=cover_art&includes[]=author",
    detailUrl:
      "https://api.mangadex.org/manga/{idCode:}?includes[]=cover_art&includes[]=author&includes[]=artist",
    galleryUrl: "https://api.mangadex.org/at-home/server/{cidCode:}",
    listRule: {
      item: "$",
      itemJsonPath: "$.data",
      title: { selector: "$.attributes.title", function: "text" },
      cover: {
        selector: "$.relationships[?(@.type=='cover_art')].attributes.fileName",
        function: "text",
      },
      coverTemplate: "https://uploads.mangadex.org/covers/{idCode:}/{cover:}.256.jpg",
      idCode: { selector: "$.id", function: "text" },
      author: {
        selector: "$.relationships[?(@.type=='author')].attributes.name",
        function: "text",
      },
    },
    detailRule: {
      title: { selector: "$.data.attributes.title", function: "text" },
      cover: {
        selector: "$.data.relationships[?(@.type=='cover_art')].attributes.fileName",
        function: "text",
      },
      coverTemplate: "https://uploads.mangadex.org/covers/{idCode:}/{cover:}.256.jpg",
      author: {
        selector: "$.data.relationships[?(@.type=='author')].attributes.name",
        function: "text",
      },
      description: { selector: "$.data.attributes.description", function: "text" },
      // 章节走独立接口（detailRule.chapterUrl）
      chapterUrl:
        "https://api.mangadex.org/manga/{idCode:}/feed?translatedLanguage[]=zh&order[chapter]=asc&limit=500&includes[]=scanlation_group",
      chapterRule: {
        item: "$",
        itemJsonPath: "$.data",
        title: { selector: "$.attributes.title", function: "text" },
        url: { selector: "$.id", function: "text" },
      },
    },
    galleryRule: {
      item: "$",
      itemJsonPath: "$.chapter.data",
      image: { selector: "$", function: "text" },
      imageUrlTemplate: "{baseUrl:}/data/{hash:}/{file:}",
      baseUrlJsonPath: "$.baseUrl",
      hashJsonPath: "$.chapter.hash",
    },
    note: "内置示例：官方开放 API，无需登录。演示 JSONPath 选择器与 URL 模板用法。",
    builtin: true,
  },
  {
    id: "html-template",
    name: "HTML 源模板（示例·需修改）",
    domain: "www.example.com",
    displayMode: "grid",
    flags: ["userAgentMobile"],
    indexUrl: "https://www.example.com/list/{page:1}",
    searchUrl: "https://www.example.com/search?q={keyword:}&page={page:1}",
    detailUrl: "https://www.example.com/comic/{idCode:}",
    galleryUrl: "https://www.example.com/chapter/{cidCode:}",
    listRule: {
      item: "ul.mh-list li",
      title: { selector: "a", function: "text" },
      cover: { selector: "img", function: "attr", param: "data-src" },
      idCode: {
        selector: "a",
        function: "attr",
        param: "href",
        regex: "comic/([^/]+)",
        replacement: "$1",
      },
      author: { selector: ".author", function: "text" },
      lastChapter: { selector: ".last", function: "text" },
    },
    detailRule: {
      title: { selector: "h1", function: "text" },
      cover: { selector: ".cover img", function: "attr", param: "src" },
      author: { selector: ".author", function: "text" },
      description: { selector: ".intro", function: "text" },
      chapterRule: {
        item: "ul.chapters li a",
        title: { selector: "this", function: "text" },
        url: {
          selector: "this",
          function: "attr",
          param: "href",
          regex: "chapter/([^/]+)",
          replacement: "$1",
        },
      },
    },
    galleryRule: {
      item: ".imgs img",
      image: { selector: "this", function: "attr", param: "data-src" },
    },
    note: "内置模板：HTML 源格式参考。选择器需按目标站点实际结构修改。",
    builtin: true,
  },
];
