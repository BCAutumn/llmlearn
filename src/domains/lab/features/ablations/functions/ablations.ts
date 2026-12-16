/**
 * Attention 论文表 3：在 base 模型上每次改一处，看英德开发集 newstest2013 上的困惑度和 BLEU。
 * 困惑度按 BPE 词元计算；这一组实验用了束搜索，但没有做检查点平均（§6.2）。
 */

export type AblationGroup = 'A' | 'B' | 'C' | 'D' | 'E' | 'big';

export interface AblationRow {
  readonly key: string;
  readonly group: AblationGroup | 'base';
  /** 图上点旁边的短名字。 */
  readonly label: string;
  /** 改了什么，读数里用。 */
  readonly change: string;
  readonly perplexity: number;
  readonly bleu: number;
  /** 参数量（百万）。表里只有改变了参数量的行才给这一列。 */
  readonly millionParams?: number | undefined;
}

export const BASE: AblationRow = {
  key: 'base',
  group: 'base',
  label: 'base',
  change: 'base 模型',
  perplexity: 4.92,
  bleu: 25.8,
  millionParams: 65,
};

export const VARIANTS: readonly AblationRow[] = [
  {
    key: 'h1',
    group: 'A',
    label: 'h = 1',
    change: '1 个头，每个头 512 维',
    perplexity: 5.29,
    bleu: 24.9,
  },
  {
    key: 'h4',
    group: 'A',
    label: 'h = 4',
    change: '4 个头，每个头 128 维',
    perplexity: 5.0,
    bleu: 25.5,
  },
  {
    key: 'h16',
    group: 'A',
    label: 'h = 16',
    change: '16 个头，每个头 32 维',
    perplexity: 4.91,
    bleu: 25.8,
  },
  {
    key: 'h32',
    group: 'A',
    label: 'h = 32',
    change: '32 个头，每个头 16 维',
    perplexity: 5.01,
    bleu: 25.4,
  },
  {
    key: 'dk16',
    group: 'B',
    label: 'd_k = 16',
    change: '键的维度 d_k 减到 16',
    perplexity: 5.16,
    bleu: 25.1,
    millionParams: 58,
  },
  {
    key: 'dk32',
    group: 'B',
    label: 'd_k = 32',
    change: '键的维度 d_k 减到 32',
    perplexity: 5.01,
    bleu: 25.4,
    millionParams: 60,
  },
  {
    key: 'n2',
    group: 'C',
    label: 'N = 2',
    change: '编码器、解码器各 2 层',
    perplexity: 6.11,
    bleu: 23.7,
    millionParams: 36,
  },
  {
    key: 'n4',
    group: 'C',
    label: 'N = 4',
    change: '各 4 层',
    perplexity: 5.19,
    bleu: 25.3,
    millionParams: 50,
  },
  {
    key: 'n8',
    group: 'C',
    label: 'N = 8',
    change: '各 8 层',
    perplexity: 4.88,
    bleu: 25.5,
    millionParams: 80,
  },
  {
    key: 'd256',
    group: 'C',
    label: 'd_model = 256',
    change: 'd_model = 256（每个头 32 维）',
    perplexity: 5.75,
    bleu: 24.5,
    millionParams: 28,
  },
  {
    key: 'd1024',
    group: 'C',
    label: 'd_model = 1024',
    change: 'd_model = 1024（每个头 128 维）',
    perplexity: 4.66,
    bleu: 26.0,
    millionParams: 168,
  },
  {
    key: 'ff1024',
    group: 'C',
    label: 'd_ff = 1024',
    change: '前馈网络中间层 1024',
    perplexity: 5.12,
    bleu: 25.4,
    millionParams: 53,
  },
  {
    key: 'ff4096',
    group: 'C',
    label: 'd_ff = 4096',
    change: '前馈网络中间层 4096',
    perplexity: 4.75,
    bleu: 26.2,
    millionParams: 90,
  },
  {
    key: 'drop0',
    group: 'D',
    label: 'dropout 0',
    change: '不用 dropout',
    perplexity: 5.77,
    bleu: 24.6,
  },
  {
    key: 'drop2',
    group: 'D',
    label: 'dropout 0.2',
    change: 'dropout 0.2',
    perplexity: 4.95,
    bleu: 25.5,
  },
  {
    key: 'ls0',
    group: 'D',
    label: 'ε_ls = 0',
    change: '不用标签平滑',
    perplexity: 4.67,
    bleu: 25.3,
  },
  {
    key: 'ls2',
    group: 'D',
    label: 'ε_ls = 0.2',
    change: '标签平滑 0.2',
    perplexity: 5.47,
    bleu: 25.7,
  },
  {
    key: 'learned',
    group: 'E',
    label: '可学习的位置',
    change: '把正弦位置编码换成可学习的位置嵌入',
    perplexity: 4.92,
    bleu: 25.7,
  },
  {
    key: 'big',
    group: 'big',
    label: 'big',
    change: 'big 模型：d_model 1024、d_ff 4096、16 个头、dropout 0.3，训练 30 万步',
    perplexity: 4.33,
    bleu: 26.4,
    millionParams: 213,
  },
];

export function rowsOf(group: AblationGroup): AblationRow[] {
  return VARIANTS.filter((row) => row.group === group);
}

export type Agreement = 'same-direction' | 'opposite' | 'tie';

/**
 * 和 base 比，困惑度和 BLEU 是不是朝同一个方向变：困惑度升、BLEU 降（或反过来）算同向。
 * 两个数里有一个和 base 一样，算持平。
 */
export function agreement(row: AblationRow, base: AblationRow = BASE): Agreement {
  const pplChange = Math.sign(row.perplexity - base.perplexity);
  const bleuChange = Math.sign(row.bleu - base.bleu);
  if (pplChange === 0 || bleuChange === 0) return 'tie';
  return pplChange === -bleuChange ? 'same-direction' : 'opposite';
}
