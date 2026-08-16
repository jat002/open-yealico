"use client";

/**
 * localStorage 封装：源规则 / 收藏 / 历史 / 阅读进度
 * 带 schema 版本号，支持导出 / 导入备份
 */

import type { Source } from "./types";

const VERSION = 1;
const KEY = "yealico.v1";

export interface Favorite {
  siteId: string;
  idCode: string;
  title: string;
  cover?: string;
  addedAt: number;
}

export interface HistoryItem {
  siteId: string;
  idCode: string;
  title: string;
  cover?: string;
  lastChapterId?: string;
  lastChapterTitle?: string;
  lastImageIndex?: number;
  totalImages?: number;
  updatedAt: number;
}

export interface Progress {
  siteId: string;
  comicId: string;
  chapterId: string;
  chapterTitle?: string;
  imageIndex: number;
  totalImages: number;
  updatedAt: number;
}

export interface StoreData {
  version: number;
  sources: Source[];
  favorites: Favorite[];
  history: HistoryItem[];
  progress: Record<string, Progress>; // key: `${siteId}/${comicId}`
}

export function emptyStore(): StoreData {
  return { version: VERSION, sources: [], favorites: [], history: [], progress: {} };
}

let cache: StoreData | null = null;

function load(): StoreData {
  if (cache) return cache;
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) {
      cache = emptyStore();
    } else {
      const parsed = JSON.parse(raw) as StoreData;
      cache = { ...emptyStore(), ...parsed, version: VERSION };
    }
  } catch {
    cache = emptyStore();
  }
  return cache;
}

function persist() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cache));
  } catch (e) {
    console.error("保存失败（可能超出 localStorage 容量）", e);
  }
}

function mutate(fn: (d: StoreData) => void) {
  const d = load();
  fn(d);
  persist();
}

/* ---------- 源 ---------- */
export function getSources(): Source[] {
  return load().sources;
}
export function getSource(id: string): Source | undefined {
  return load().sources.find((s) => s.id === id);
}
export function addSource(source: Source) {
  mutate((d) => {
    d.sources = d.sources.filter((s) => s.id !== source.id);
    d.sources.push(source);
  });
}
export function removeSource(id: string) {
  mutate((d) => {
    d.sources = d.sources.filter((s) => s.id !== id);
    d.favorites = d.favorites.filter((f) => f.siteId !== id);
    d.history = d.history.filter((h) => h.siteId !== id);
  });
}

/* ---------- 收藏 ---------- */
export function getFavorites(): Favorite[] {
  return load().favorites;
}
export function isFavorite(siteId: string, idCode: string): boolean {
  return load().favorites.some((f) => f.siteId === siteId && f.idCode === idCode);
}
export function toggleFavorite(item: Favorite): boolean {
  let added = false;
  mutate((d) => {
    const idx = d.favorites.findIndex((f) => f.siteId === item.siteId && f.idCode === item.idCode);
    if (idx >= 0) {
      d.favorites.splice(idx, 1);
    } else {
      d.favorites.unshift({ ...item, addedAt: Date.now() });
      added = true;
    }
  });
  return added;
}

/* ---------- 历史 ---------- */
export function getHistory(): HistoryItem[] {
  return load().history;
}
export function recordHistory(item: Omit<HistoryItem, "updatedAt">) {
  mutate((d) => {
    d.history = d.history.filter((h) => !(h.siteId === item.siteId && h.idCode === item.idCode));
    d.history.unshift({ ...item, updatedAt: Date.now() });
    d.history = d.history.slice(0, 100);
  });
}

/* ---------- 进度 ---------- */
export function getProgress(siteId: string, comicId: string): Progress | undefined {
  return load().progress[`${siteId}/${comicId}`];
}
export function setProgress(p: Progress) {
  mutate((d) => {
    d.progress[`${p.siteId}/${p.comicId}`] = { ...p, updatedAt: Date.now() };
  });
}

/* ---------- 导入导出 ---------- */
export function exportData(): string {
  return JSON.stringify(load(), null, 2);
}
export function importData(json: string): { ok: boolean; error?: string } {
  try {
    const parsed = JSON.parse(json) as Partial<StoreData>;
    if (!parsed || !Array.isArray(parsed.sources)) {
      return { ok: false, error: "格式错误：缺少 sources 数组" };
    }
    const merged: StoreData = {
      ...load(),
      ...parsed,
      sources: parsed.sources as Source[],
      favorites: Array.isArray(parsed.favorites) ? (parsed.favorites as Favorite[]) : [],
      history: Array.isArray(parsed.history) ? (parsed.history as HistoryItem[]) : [],
      progress: parsed.progress && typeof parsed.progress === "object" ? (parsed.progress as Record<string, Progress>) : {},
      version: VERSION,
    };
    cache = merged;
    persist();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
