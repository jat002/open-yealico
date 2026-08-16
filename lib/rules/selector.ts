import type { Cheerio, CheerioAPI } from "cheerio";
import type { AnyNode, Element } from "domhandler";
import { JSONPath } from "jsonpath-plus";
import type { Selector } from "../types";

/**
 * Selector 执行器：
 * - HTML 场景：基于 cheerio 元素，selector 为 CSS 选择器或 `this`
 * - JSON 场景：selector 为 JSONPath（`$..items`）或 `this`
 *
 * 支持函数链：text / html / attr / replace("a", with: "b") / decodeBase64 / reversed / trim
 */

type El = Cheerio<AnyNode> | Element | undefined;

function isCheerioElement(v: unknown): v is El {
  return v !== undefined && v !== null && typeof (v as Cheerio<AnyNode>).find === "function";
}

/** 对 cheerio 元素执行选择器，返回元素集合 */
function selectHtml(container: El, selector: string): (AnyNode | Element)[] {
  if (!container) return [];
  if (selector === "this" || selector === "." || selector === "") {
    // container 可能是 Cheerio 集合（包装单个元素）或原生元素
    if ((container as Cheerio<AnyNode>).length !== undefined && typeof (container as Cheerio<AnyNode>).length === "number") {
      const els = (container as Cheerio<AnyNode>).toArray();
      return els.length > 0 ? els : [container as Element];
    }
    return [container as Element];
  }
  const els = (container as Cheerio<AnyNode>).find(selector);
  return els.toArray();
}

/** 对 JSON 值执行选择器，返回值列表 */
function selectJson(value: unknown, selector: string): unknown[] {
  if (!selector || selector === "this" || selector === "$") {
    return [value];
  }
  if (typeof value !== "object" || value === null) return [];
  try {
    const results = JSONPath({ path: selector, json: value }) as unknown[];
    return Array.isArray(results) ? results : [results];
  } catch {
    return [];
  }
}

/** 单个函数应用 */
function applyFn(fn: string, value: string): string {
  switch (fn) {
    case "text":
      return value;
    case "html":
      return value;
    case "trim":
      return value.trim();
    case "reversed":
      return value.split("").reverse().join("");
    case "decodeBase64": {
      try {
        return Buffer.from(value, "base64").toString("utf-8");
      } catch {
        return value;
      }
    }
    case "decompressFromBase64":
      // 预留：gzip 后 base64，多数场景用不到
      return value;
    default: {
      // replace("a", with: "b")
      const m = /^replace\(\s*"([^"]*)"\s*,\s*with:\s*"([^"]*)"\s*\)$/.exec(fn);
      if (m) {
        return value.split(m[1]).join(m[2]);
      }
      return value;
    }
  }
}

/** 执行整个选择器定义，返回字符串结果（取第一个匹配） */
export function evalSelector(
  container: El | unknown,
  sel: Selector | undefined,
  opts?: { html?: boolean; $?: CheerioAPI }
): string {
  if (!sel) return "";

  const selector = sel.selector ?? "this";
  const isHtml = opts?.html ?? isCheerioElement(container);
  const $ = opts?.$;

  let raw: string | undefined;

  if (isHtml) {
    const els = selectHtml(container as El, selector);
    if (els.length === 0) return "";
    const el = els[0];

    // function 逗号分隔链式处理
    const fns = (sel.function ?? "").split(",").map((f) => f.trim()).filter(Boolean);
    if (fns.length === 0) {
      // 默认：返回元素 HTML
      raw = $ ? ($(el).html() ?? "") : (container as Cheerio<AnyNode>).html() ?? "";
    } else if (fns[0] === "attr" && sel.param) {
      const params = sel.param.split(",").map((p) => p.trim());
      const vals = params.map((p) => (el as Element).attribs?.[p] ?? "");
      raw = vals.join(",");
      // 之后可继续链式 replace 等
      for (const fn of fns.slice(1)) raw = applyFn(fn, raw);
    } else {
      // text / html / 其它函数
      if ($) {
        const $el = $(el);
        raw = fns[0] === "html" ? ($el.html() ?? "") : ($el.text() ?? "");
      } else {
        raw = fns[0] === "html" ? (container as Cheerio<AnyNode>).html() ?? "" : (container as Cheerio<AnyNode>).text() ?? "";
      }
      for (const fn of fns.slice(1)) raw = applyFn(fn, raw);
    }
  } else {
    // JSON 场景
    const vals = selectJson(container, selector);
    if (vals.length === 0) return "";
    let v = vals[0];
    if (sel.param) {
      // 对象取属性
      v = (v as Record<string, unknown>)?.[sel.param] ?? "";
    }
    if (v === undefined || v === null) return "";
    // 对象值（如 MangaDex 多语言标题 {zh,en}）：递归取第一个非空字符串
    if (typeof v === "object") {
      const s = firstStringValue(v);
      raw = s ?? "";
    } else {
      raw = String(v);
    }
    const fns = (sel.function ?? "").split(",").map((f) => f.trim()).filter(Boolean);
    for (const fn of fns) raw = applyFn(fn, raw);
  }

  // 正则替换
  if (sel.regex) {
    let replacement = sel.replacement ?? "$1";
    const useSourceOnFail = replacement.includes("|{source:}");
    if (useSourceOnFail) replacement = replacement.replace("|{source:}", "");
    try {
      const re = new RegExp(sel.regex);
      const m = re.exec(raw);
      if (m) {
        raw = raw.replace(re, replacement);
      } else if (!useSourceOnFail) {
        raw = "";
      }
    } catch {
      raw = "";
    }
  }
  return (raw ?? "").trim();
}

/** 从集合中批量执行选择器 */
export function evalSelectorAll(
  items: El[] | unknown[],
  sel: Selector | undefined,
  opts?: { html?: boolean; $?: CheerioAPI }
): string[] {
  if (!sel) return [];
  return items.map((it) => evalSelector(it, sel, opts));
}

/** 判断一个值是否为 HTML 元素集合（用于引擎分流） */
export function isHtmlContainer(c: unknown): boolean {
  return isCheerioElement(c);
}

/** 递归取对象中第一个非空字符串值（处理多语言标题等） */
function firstStringValue(v: unknown): string | undefined {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) {
    for (const item of v) {
      const s = firstStringValue(item);
      if (s) return s;
    }
  }
  if (v && typeof v === "object") {
    for (const val of Object.values(v as Record<string, unknown>)) {
      const s = firstStringValue(val);
      if (s) return s;
    }
  }
  return undefined;
}
