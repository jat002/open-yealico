/**
 * 规则相关类型定义 —— 兼容 Yealico SiteRule 风格的简化版
 */

/** Selector：定位元素 + 后处理（Yealico 五要素） */
export interface Selector {
  /** CSS3 选择器；`this` 表示当前元素；JSON 源可写 JSONPath（`$..key`） */
  selector?: string;
  /**
   * 取值函数，逗号分隔可链式：
   * `text` 文本 | `html` 内层 HTML | `attr` 取属性（配合 param）| `decodeBase64` | `reversed` |
   * `replace("a", with: "b")` 字符串替换
   */
  function?: string;
  /** function 为 attr 时的属性名（逗号分隔多个） */
  param?: string;
  /** 正则，至少包含一个分组，用 $1、$2 引用 */
  regex?: string;
  /** 替换结果，默认 $1；`|{source:}` 表示匹配失败保留原值 */
  replacement?: string;
}

/** 列表页规则：从列表页定位每条漫画卡片 */
export interface ListRule {
  /** 定位所有列表项的容器选择器（CSS 或 JSONPath）。详情页规则可省略 */
  item?: string;
  title?: Selector;
  cover?: Selector;
  /** 从 item 中提取 idCode，用于拼接 detailUrl 的 {idCode:} */
  idCode?: Selector;
  author?: Selector;
  category?: Selector;
  status?: Selector;
  lastChapter?: Selector;
  largeImage?: Selector;
  /** 用于 JSON 源：列表数据所在 JSONPath，缺省为 $ */
  itemJsonPath?: string;
  /**
   * 封面 URL 模板（JSON 源常用）：支持 {idCode:} 与 {cover:}
   * 例：https://cdn.example.com/covers/{idCode:}/{cover:}
   * 此时 cover 选择器只需提取相对路径/文件名
   */
  coverTemplate?: string;
}

/** 章节规则：从详情页提取章节列表 */
export interface ChapterRule {
  /** 定位所有章节项的容器选择器 */
  item: string;
  title?: Selector;
  /** 提取章节 idCode 或完整 URL，用于 {cidCode:} 或直接访问 */
  url?: Selector;
  datetime?: Selector;
  /** JSON 源：章节数据所在 JSONPath */
  itemJsonPath?: string;
}

/** 图片规则：从章节页提取图片 */
export interface GalleryRule {
  /** 定位所有图片项 */
  item: string;
  /** 从 item 中提取图片 URL */
  image?: Selector;
  /** 若图片需要进入二级页获取，用该选择器提取二级页 URL，再到那里取 image */
  link?: Selector;
  /** JSON 源：图片数组所在 JSONPath */
  itemJsonPath?: string;
  /**
   * JSON 源：图片 URL 模板，支持 {baseUrl:} {hash:} {file:} 占位符
   * 例：{baseUrl:}/data/{hash:}/{file:}（MangaDex at-home 结构）
   */
  imageUrlTemplate?: string;
  /** JSON 源：从响应中提取 baseUrl 的 JSONPath */
  baseUrlJsonPath?: string;
  /** JSON 源：从响应中提取 hash 的 JSONPath */
  hashJsonPath?: string;
  /**
   * HTML 源：分页翻页链接选择器（如 e-hentai 的 `a#next`）。
   * 配置后引擎沿 next 链逐页抓取图片，直到没有下一页
   */
  nextSelector?: string;
}

/** 详情页规则（含章节） */
export interface DetailRule extends ListRule {
  description?: Selector;
  updateTime?: Selector;
  /** 章节列表规则 */
  chapterRule?: ChapterRule;
  /**
   * 独立章节接口 URL（部分 JSON 源章节数据不在详情页）：
   * 支持 {idCode:} 占位符；配置后章节从该地址抓取而非详情页
   */
  chapterUrl?: string;
  /**
   * 单章节模式：把整个漫画作为单个章节（用于"一页一图 + next 链"的站点，
   * 如 e-hentai）。chapterRule.item 只取第一个匹配项作为章节入口
   */
  singleChapter?: boolean;
}

/** 漫画源（Site） */
export interface Source {
  id: string;
  name: string;
  domain: string;
  /** grid | list | text */
  displayMode?: "grid" | "list" | "text";
  /** 抓取请求头（JSON 对象） */
  headers?: Record<string, string>;
  /** 请求时附加 cookie */
  cookies?: string;
  /** 标志位：userAgentMobile / gbkCharsetIndex|Detail|Gallery|Search / postSearch 等 */
  flags?: string[];
  /** 列表页 URL，支持 {page:start:increment} */
  indexUrl: string;
  /** 搜索 URL，支持 {keyword:} 与 {page:} */
  searchUrl?: string;
  /** 详情 URL，支持 {idCode:} */
  detailUrl?: string;
  /** 章节页 URL，支持 {cidCode:} */
  galleryUrl?: string;
  /** 列表页规则 */
  listRule: ListRule;
  /** 详情页规则（含章节） */
  detailRule?: DetailRule;
  /** 章节图片规则 */
  galleryRule?: GalleryRule;
  /**
   * 内置处理器：站点数据结构特殊（二进制索引/hash 算法），
   * 无法用纯 JSON 规则表达时指定。支持 "hitomi" / "ehentai"
   */
  handler?: "hitomi" | "ehentai";
  /** hitomi 专用：列表语言代码（对应 nozomi 文件名，如 all / chinese / english） */
  hitomiLanguage?: string;
  /** 备注 */
  note?: string;
  /** 是否为内置示例 */
  builtin?: boolean;
}

/** 列表中的一部漫画 */
export interface ComicItem {
  title: string;
  cover?: string;
  idCode: string;
  author?: string;
  category?: string;
  status?: string;
  lastChapter?: string;
}

/** 章节 */
export interface Chapter {
  id: string;
  title: string;
  url: string;
  datetime?: string;
}

/** 漫画详情 */
export interface ComicDetail {
  title: string;
  cover?: string;
  author?: string;
  category?: string;
  status?: string;
  description?: string;
  updateTime?: string;
  chapters: Chapter[];
}

/** 章节图片列表 */
export interface GalleryData {
  images: string[];
  title?: string;
}
