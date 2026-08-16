"use client";

import { useState } from "react";
import Link from "next/link";
import type { Source } from "@/lib/types";
import { useSources, api } from "@/lib/useStore";
import { testRule } from "@/lib/api";

function genId(): string {
  return `src_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** 从空模板新建源 */
function emptySource(): Source {
  return {
    id: genId(),
    name: "",
    domain: "",
    displayMode: "grid",
    indexUrl: "",
    listRule: { item: "" },
  };
}

const TEMPLATE = JSON.stringify(
  {
    name: "示例源",
    domain: "www.example.com",
    displayMode: "grid",
    flags: ["userAgentMobile"],
    indexUrl: "https://www.example.com/list/{page:1}",
    searchUrl: "https://www.example.com/search?q={keyword:}&page={page:1}",
    detailUrl: "https://www.example.com/comic/{idCode:}",
    galleryUrl: "https://www.example.com/chapter/{cidCode:}",
    listRule: {
      item: "ul.list li",
      title: { selector: "a", function: "text" },
      cover: { selector: "img", function: "attr", param: "data-src" },
      idCode: { selector: "a", function: "attr", param: "href", regex: "comic/([^/]+)", replacement: "$1" },
    },
    detailRule: {
      title: { selector: "h1", function: "text" },
      chapterRule: {
        item: "ul.chapters a",
        title: { selector: "this", function: "text" },
        url: { selector: "this", function: "attr", param: "href" },
      },
    },
    galleryRule: {
      item: ".imgs img",
      image: { selector: "this", function: "attr", param: "data-src" },
    },
  },
  null,
  2
);

export default function SourcesPage() {
  const sources = useSources();
  const [editing, setEditing] = useState<Source | null>(null);
  const [mode, setMode] = useState<"form" | "json">("form");
  const [jsonText, setJsonText] = useState(TEMPLATE);
  const [testResult, setTestResult] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const parseJson = (): Source | null => {
    try {
      const obj = JSON.parse(jsonText) as Partial<Source>;
      if (!obj.listRule?.item) throw new Error("listRule.item 必填");
      const src: Source = {
        ...emptySource(),
        ...obj,
        listRule: { ...(obj.listRule ?? { item: "" }) },
        detailRule: obj.detailRule ? { ...obj.detailRule } : undefined,
        galleryRule: obj.galleryRule ? { ...obj.galleryRule } : undefined,
      };
      return src;
    } catch (e) {
      setError(`JSON 解析失败：${(e as Error).message}`);
      return null;
    }
  };

  const startNew = () => {
    setEditing(emptySource());
    setMode("json");
    setJsonText(TEMPLATE);
    setTestResult("");
    setError("");
  };

  const startEdit = (s: Source) => {
    setEditing(s);
    setMode("json");
    setJsonText(JSON.stringify(s, null, 2));
    setTestResult("");
    setError("");
  };

  const save = () => {
    if (mode === "json") {
      const src = parseJson();
      if (!src) return;
      if (!src.name.trim()) {
        setError("请填写源名称");
        return;
      }
      src.id = editing?.id ?? genId();
      api.addSource(src);
    } else if (editing) {
      if (!editing.name.trim() || !editing.domain.trim() || !editing.indexUrl) {
        setError("请填写名称 / 域名 / 列表页 URL");
        return;
      }
      if (!editing.id) editing.id = genId();
      api.addSource(editing);
    }
    setEditing(null);
    setError("");
  };

  const doTest = async () => {
    setBusy(true);
    setTestResult("");
    const src = mode === "json" ? parseJson() : editing;
    if (!src) {
      setBusy(false);
      return;
    }
    if (!src.id) src.id = genId();
    try {
      const report = await testRule(src);
      setTestResult(JSON.stringify(report, null, 2));
    } catch (e) {
      setTestResult(`测试失败：${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-white">源管理</h1>
        <button className="btn-primary" onClick={startNew}>
          ＋ 新建源
        </button>
      </div>

      {/* 源列表 */}
      <div className="space-y-2">
        {sources.length === 0 && (
          <div className="card p-8 text-center text-sm text-slate-500">
            还没有任何源。点击右上角"新建源"开始。
          </div>
        )}
        {sources.map((s) => (
          <div key={s.id} className="card flex items-center gap-3 p-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600/20 text-indigo-400">
              ◈
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate text-sm font-medium text-white">{s.name}</p>
                {s.builtin && (
                  <span className="rounded bg-emerald-600/20 px-1.5 py-0.5 text-[10px] text-emerald-400">
                    内置
                  </span>
                )}
              </div>
              <p className="truncate text-xs text-slate-500">{s.domain}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Link href={`/browse?site=${s.id}`} className="btn-ghost !px-3 !py-1.5 text-xs">
                浏览
              </Link>
              <button className="btn-ghost !px-3 !py-1.5 text-xs" onClick={() => startEdit(s)}>
                编辑
              </button>
              <button
                className="btn-danger !px-3 !py-1.5 text-xs"
                onClick={() => {
                  if (confirm(`删除源「${s.name}」？`)) api.removeSource(s.id);
                }}
              >
                删除
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* 编辑器 */}
      {editing && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              {mode === "form" ? "编辑源" : "规则编辑器"}
            </h2>
            <div className="flex gap-1">
              <button
                className={`rounded-lg px-3 py-1.5 text-xs ${mode === "json" ? "bg-indigo-600 text-white" : "bg-ink-800 text-slate-400"}`}
                onClick={() => setMode("json")}
              >
                JSON 模式
              </button>
              <button
                className={`rounded-lg px-3 py-1.5 text-xs ${mode === "form" ? "bg-indigo-600 text-white" : "bg-ink-800 text-slate-400"}`}
                onClick={() => setMode("form")}
              >
                表单模式
              </button>
            </div>
          </div>

          {mode === "json" ? (
            <textarea
              className="input min-h-[420px] font-mono text-xs"
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              spellCheck={false}
            />
          ) : (
            <FormEditor source={editing} onChange={setEditing} />
          )}

          {error && <p className="mt-3 text-sm text-rose-400">{error}</p>}

          {testResult && (
            <pre className="mt-4 max-h-72 overflow-auto rounded-lg bg-black/40 p-3 text-xs text-emerald-300">
              {testResult}
            </pre>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={save} disabled={busy}>
              保存
            </button>
            <button className="btn-ghost" onClick={doTest} disabled={busy}>
              {busy ? "测试中…" : "测试规则"}
            </button>
            <button className="btn-ghost" onClick={() => setEditing(null)}>
              取消
            </button>
          </div>
        </div>
      )}

      {/* 格式说明 */}
      <div className="card p-5 text-sm leading-relaxed text-slate-400">
        <h3 className="mb-2 font-semibold text-white">规则格式速览</h3>
        <p>
          兼容 Yealico 风格的站点规则。核心概念：<code className="text-indigo-300">占位符</code>{" "}
          拼 URL、<code className="text-indigo-300">选择器</code> 提取数据。
        </p>
        <ul className="mt-2 list-inside list-disc space-y-1 text-xs">
          <li>
            <b className="text-slate-300">占位符：</b>
            <code>{`{page:1}`}</code> 分页（起点 1，可写 <code>{`{page:1:2}`}</code> 步长 2）、
            <code>{`{idCode:}`}</code> 列表项 ID、<code>{`{cidCode:}`}</code> 章节 ID、
            <code>{`{keyword:}`}</code> 搜索词
          </li>
          <li>
            <b className="text-slate-300">Selector 五要素：</b>
            <code>selector</code>（CSS 或 JSONPath，<code>this</code> 表示当前元素）、
            <code>function</code>（text/html/attr/replace("a", with: "b")）、
            <code>param</code>（attr 属性名）、<code>regex</code>（分组提取）、
            <code>replacement</code>（默认 $1，<code>|{`{source:}`}</code> 保底原值）
          </li>
          <li>
            <b className="text-slate-300">三层规则：</b>
            <code>listRule</code>（列表页→漫画卡片）、<code>detailRule</code>（详情页→章节）、
            <code>galleryRule</code>（章节页→图片）
          </li>
          <li>
            <b className="text-slate-300">JSON 源：</b>选择器写 JSONPath（如{" "}
            <code>$.data</code>、<code>$.attributes.title</code>），可配{" "}
            <code>itemJsonPath</code> / <code>coverTemplate</code> /{" "}
            <code>imageUrlTemplate</code>，参考内置 MangaDex 源
          </li>
          <li>
            <b className="text-slate-300">标志位 flags：</b>
            <code>userAgentMobile</code> 移动 UA、<code>gbkCharsetIndex</code> 等编码、
            <code>postSearch</code> 用 POST 请求
          </li>
        </ul>
      </div>
    </div>
  );
}

/** 表单模式：常用字段 */
function FormEditor({ source, onChange }: { source: Source; onChange: (s: Source) => void }) {
  const set = (patch: Partial<Source>) => onChange({ ...source, ...patch });
  const setList = (patch: Partial<Source["listRule"]>) =>
    onChange({ ...source, listRule: { ...source.listRule, ...patch } });

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="名称" hint="源名称">
        <input className="input" value={source.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <Field label="域名" hint="用于 Referer 防盗链">
        <input className="input" value={source.domain} onChange={(e) => set({ domain: e.target.value })} />
      </Field>
      <Field label="列表页 URL">
        <input className="input" value={source.indexUrl} onChange={(e) => set({ indexUrl: e.target.value })} />
      </Field>
      <Field label="搜索 URL" hint="可选，支持 {keyword:}">
        <input className="input" value={source.searchUrl ?? ""} onChange={(e) => set({ searchUrl: e.target.value })} />
      </Field>
      <Field label="详情页 URL" hint="支持 {idCode:}">
        <input className="input" value={source.detailUrl ?? ""} onChange={(e) => set({ detailUrl: e.target.value })} />
      </Field>
      <Field label="章节页 URL" hint="支持 {cidCode:}">
        <input className="input" value={source.galleryUrl ?? ""} onChange={(e) => set({ galleryUrl: e.target.value })} />
      </Field>
      <Field label="列表项选择器" hint="CSS，如 ul.list li">
        <input className="input" value={source.listRule.item} onChange={(e) => setList({ item: e.target.value })} />
      </Field>
      <Field label="标题选择器" hint="如 a">
        <input className="input" value={source.listRule.title?.selector ?? ""} onChange={(e) => setList({ title: { selector: e.target.value, function: "text" } })} />
      </Field>
      <Field label="封面选择器" hint="如 img，配合 attr">
        <input className="input" value={source.listRule.cover?.selector ?? ""} onChange={(e) => setList({ cover: { selector: e.target.value, function: "attr", param: "src" } })} />
      </Field>
      <Field label="ID 提取选择器" hint="从列表项提取详情页 ID">
        <input className="input" value={source.listRule.idCode?.selector ?? ""} onChange={(e) => setList({ idCode: { selector: e.target.value, function: "attr", param: "href" } })} />
      </Field>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-400">
        {label}
        {hint && <span className="ml-2 font-normal text-slate-600">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
