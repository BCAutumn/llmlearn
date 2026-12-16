/**
 * 自注意力的三种掩码，按 T5 论文图 3 的说法：全部可见、因果掩码、带前缀的因果掩码。
 * 三种可以统一成一条规则：前缀里的词谁都能看；前缀之外，只能看自己和左边的词。
 * 前缀长度取 0 就是因果掩码，取整句长度就是全部可见。
 */

export type MaskKind = 'causal' | 'prefix' | 'full';

/**
 * 第 i 个词（这一行的查询）能不能看第 j 个词（这一列的键），都从 0 数起。
 * prefix 是前缀的长度：位置 0 到 prefix − 1 属于前缀。
 */
export function canSee(i: number, j: number, prefix: number): boolean {
  return j < prefix || j <= i;
}

/** n 个词、前缀长度为 prefix 时，整张“谁能看见谁”的表。 */
export function visibility(n: number, prefix: number): boolean[][] {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => canSee(i, j, prefix)),
  );
}

/**
 * 这个前缀长度对应哪一种掩码。前缀只有 1 个词时，第一个词本来就谁都能看，
 * 和因果掩码完全一样，所以也算因果掩码。
 */
export function maskKind(n: number, prefix: number): MaskKind {
  if (prefix >= n) return 'full';
  if (prefix <= 1) return 'causal';
  return 'prefix';
}

/** 第 i 行能看见几个词：前缀和自己左边，取多的那个。 */
export function visibleInRow(i: number, prefix: number): number {
  return Math.max(prefix, i + 1);
}
