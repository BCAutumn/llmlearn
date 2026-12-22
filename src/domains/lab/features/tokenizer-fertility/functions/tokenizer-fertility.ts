export type FertilityTab = 'unfairness' | 'vocab-tradeoff';

export const FERTILITY_TABS = [
  { key: 'unfairness', label: '跨语言词元税（Petrov 2023）' },
  { key: 'vocab-tradeoff', label: '大词表的压缩收益（Llama 3）' },
] as const;

export function isFertilityTab(key: string): key is FertilityTab {
  return key === 'unfairness' || key === 'vocab-tradeoff';
}

export interface LanguageParityRow {
  readonly key: string;
  readonly label: string;
  /** 表达同一含义所需词元数相对英文的典型倍数（参考 Petrov 等 2023 对 cl100k_base 的实证范围）。 */
  readonly relativeCost: number;
  readonly note: string;
}

export const LANGUAGE_PARITY_ROWS = [
  {
    key: 'en',
    label: '英文（基准）',
    relativeCost: 1.0,
    note: '分词器训练语料以英文为主，高频英文单词大多只需 1 个词元。',
  },
  {
    key: 'zh',
    label: '中文（典型范围）',
    relativeCost: 2.0,
    note: 'Petrov 等（2023）显示，在英文主导的 cl100k_base 下表达同一内容，中文词元数常见为英文的 1.6×–2.5×（此处取中位约 2.0× 作示意）。',
  },
  {
    key: 'my',
    label: '缅甸语 / 掸语等',
    relativeCost: 15.0,
    note: '低资源非拉丁文字在 cl100k_base 下几乎退化为单字节切分，词元数可达英文的 15 倍：账单贵 15 倍、有效上下文窗口缩水到 1/15。',
  },
] as const satisfies readonly LanguageParityRow[];

/** Llama 2（32K 词表）与 Llama 3（128K 词表）的英文压缩率对照（Llama 3 报告 §3.2.1）。 */
export const LLAMA_COMPRESSION_COMPARE = [
  { key: 'llama2', label: 'Llama 2（32K 词表）', charsPerToken: 3.17 },
  { key: 'llama3', label: 'Llama 3（128K 词表）', charsPerToken: 3.94 },
] as const;
