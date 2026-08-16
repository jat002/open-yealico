"use client";

import { useSyncExternalStore } from "react";
import * as store from "./store";
import type { Favorite, HistoryItem, Progress } from "./store";
import type { Source } from "./types";

/**
 * React 数据 Hook：订阅 localStorage 存储（通过 useSyncExternalStore 触发重渲染）
 */

const listeners = new Set<() => void>();
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
export function notifyStoreChange() {
  listeners.forEach((cb) => cb());
}

// 让 store 模块内部 mutation 后触发通知：包装函数
function wrap<T extends (...args: never[]) => unknown>(fn: T): T {
  return ((...args: never[]) => {
    const r = fn(...args);
    notifyStoreChange();
    return r;
  }) as T;
}

export const api = {
  addSource: wrap(store.addSource),
  removeSource: wrap(store.removeSource),
  toggleFavorite: wrap(store.toggleFavorite),
  recordHistory: wrap(store.recordHistory),
  setProgress: wrap(store.setProgress),
  importData: wrap(store.importData),
};

export function useSources(): Source[] {
  return useSyncExternalStore(
    subscribe,
    () => store.getSources(),
    () => []
  );
}

export function useSource(id: string | null): Source | undefined {
  const sources = useSources();
  return id ? sources.find((s) => s.id === id) : undefined;
}

export function useFavorites(): Favorite[] {
  return useSyncExternalStore(
    subscribe,
    () => store.getFavorites(),
    () => []
  );
}

export function useHistory(): HistoryItem[] {
  return useSyncExternalStore(
    subscribe,
    () => store.getHistory(),
    () => []
  );
}

export function useProgress(siteId: string, comicId: string): Progress | undefined {
  return useSyncExternalStore(
    subscribe,
    () => store.getProgress(siteId, comicId),
    () => undefined
  );
}
