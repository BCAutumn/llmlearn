export type FertilityTab = 'unfairness' | 'vocab-tradeoff';

export const FERTILITY_TABS = [
  { key: 'unfairness', label: '跨语言词元倍数（Petrov 2023）' },
  { key: 'vocab-tradeoff', label: '大词表的压缩收益（Llama 3）' },
] as const;

export function isFertilityTab(key: string): key is FertilityTab {
  return key === 'unfairness' || key === 'vocab-tradeoff';
}

export interface LanguageParityRow {
  readonly key: string;
  readonly label: string;
  /**
   * 跨语言词元倍数（Tokenization Premium）：
   * Petrov 等（2023，表 1）在 FLORES-200 平行语料上测得的 ChatGPT / GPT-4（cl100k_base）
   * 相对英语的词元消耗倍数。
   */
  readonly relativeCost: number;
  readonly note: string;
}

export const LANGUAGE_PARITY_ROWS = [
  {
    key: 'en',
    label: '英语（基准）',
    relativeCost: 1.0,
    note: '英文是 cl100k_base 训练语料的主体，常用单词大多只占 1 个词元。',
  },
  {
    key: 'zh',
    label: '简体中文',
    relativeCost: 1.91,
    note: 'Petrov 等（2023 表 1）在 FLORES-200 上实测：表达相同语义时，简体中文在 cl100k_base 下消耗约 1.91 倍词元。',
  },
  {
    key: 'my',
    label: '缅甸语',
    relativeCost: 11.7,
    note: '非拉丁低资源文字在英文主导词表里合并不足，实测消耗英语 11.70 倍词元。',
  },
  {
    key: 'shn',
    label: '掸语',
    relativeCost: 15.05,
    note: 'Petrov 等（2023 表 1）中差距最大的语种之一，实测达英语 15.05 倍：按词元计费贵约 15 倍、同窗口可装信息量缩至约 1/15。',
  },
] as const satisfies readonly LanguageParityRow[];

/** Llama 2（32K 词表）与 Llama 3（128K 词表）的英文压缩率对照（Llama 3 报告 §3.2）。 */
export const LLAMA_COMPRESSION_COMPARE = [
  { key: 'llama2', label: 'Llama 2（32K 词表）', charsPerToken: 3.17 },
  { key: 'llama3', label: 'Llama 3（128K 词表）', charsPerToken: 3.94 },
] as const;
