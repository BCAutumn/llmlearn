import type { z } from 'astro/zod';

/**
 * 浏览器本地存储的类型安全读写。读者的进度和偏好只存在他自己的浏览器里。
 *
 * 读取时用 schema 校验：存储格式升级、或者用户手动改过数据时，
 * 校验失败就当作没有存过，而不是让页面带着坏数据运行。
 */
export function readStored<S extends z.ZodType>(key: string, schema: S): z.infer<S> | undefined {
  const raw = window.localStorage.getItem(key);
  if (raw === null) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    console.warn(`[local-storage] ${key} 不是合法 JSON，已忽略`);
    return undefined;
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    console.warn(`[local-storage] ${key} 的数据格式不符，已忽略`, result.error.issues);
    return undefined;
  }
  return result.data;
}

export function writeStored(key: string, value: unknown): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}
