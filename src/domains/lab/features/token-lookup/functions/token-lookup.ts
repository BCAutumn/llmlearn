import type { VocabularyEntry } from '../definitions/toy-vocabulary';

export interface LookupResult {
  /** 每个词元的编号，从 1 数起。 */
  readonly ids: readonly number[];
  /** 查表得到的矩阵 X：第 i 行是第 i 个词元的向量。 */
  readonly rows: readonly (readonly number[])[];
}

/** 逐个词元查编号、取向量，按顺序叠成矩阵 X。词表里没有的词元直接报错：玩具数据写错了应该立刻暴露。 */
export function lookUp(
  tokens: readonly string[],
  vocabulary: readonly VocabularyEntry[],
): LookupResult {
  const ids = tokens.map((token) => {
    const index = vocabulary.findIndex((entry) => entry.token === token);
    if (index < 0) throw new Error(`词表里没有词元“${token}”`);
    return index + 1;
  });
  const rows = ids.map((id) => vocabulary[id - 1]?.vector ?? []);
  return { ids, rows };
}

/** 句子里编号为 id 的词元出现在哪些位置（从 1 数起）。 */
export function positionsOf(ids: readonly number[], id: number): number[] {
  return ids.flatMap((value, i) => (value === id ? [i + 1] : []));
}
