/**
 * 解析正文里的概念链接语法。
 *
 * 语法沿用维基/Obsidian 的习惯，作者不需要会写代码：
 * - `[[softmax]]`：显示概念的中文名；
 * - `[[dot-product|点积运算]]`：显示竖线后面的文字。
 *
 * 这里只做纯文本切分，不关心概念是否存在：存在性校验交给调用方，
 * 这样同一个解析器能同时服务章节正文（remark 插件）和概念卡正文。
 */

export type TextSegment =
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'ref'; readonly id: string; readonly label: string | undefined };

// 只接受 id 的合法字符，避免把 `[[1, 2], [3, 4]]` 这类数组写法误判为概念链接。
const REF_PATTERN = /\[\[([a-z0-9]+(?:-[a-z0-9]+)*)(?:\|([^\]\n]+))?\]\]/g;

export function parseConceptRefs(input: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let cursor = 0;
  for (const match of input.matchAll(REF_PATTERN)) {
    const [whole, id, label] = match;
    // matchAll 的结果里 index 一定存在，id 由正则的必选分组保证
    if (id === undefined) continue;
    const start = match.index;
    if (start > cursor) segments.push({ kind: 'text', value: input.slice(cursor, start) });
    const trimmed = label?.trim();
    segments.push({ kind: 'ref', id, label: trimmed === '' ? undefined : trimmed });
    cursor = start + whole.length;
  }
  if (cursor < input.length) segments.push({ kind: 'text', value: input.slice(cursor) });
  return segments;
}

export function hasConceptRef(segments: readonly TextSegment[]): boolean {
  return segments.some((segment) => segment.kind === 'ref');
}
