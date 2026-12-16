/**
 * Attention 论文表 2：newstest2014 上的 BLEU 和训练成本（浮点运算次数）。
 * 空着的格子论文没有给数，这里记为 undefined，图里就不画那个点。
 */

export type LanguagePair = 'en-de' | 'en-fr';

export interface ResultRow {
  readonly key: string;
  /** 论文表里的写法。 */
  readonly name: string;
  readonly ensemble: boolean;
  readonly transformer: boolean;
  readonly bleu: Readonly<Record<LanguagePair, number | undefined>>;
  readonly flops: Readonly<Record<LanguagePair, number | undefined>>;
}

export const TABLE2: readonly ResultRow[] = [
  {
    key: 'bytenet',
    name: 'ByteNet',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': 23.75, 'en-fr': undefined },
    flops: { 'en-de': undefined, 'en-fr': undefined },
  },
  {
    key: 'deep-att',
    name: 'Deep-Att + PosUnk',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': undefined, 'en-fr': 39.2 },
    flops: { 'en-de': undefined, 'en-fr': 1.0e20 },
  },
  {
    key: 'gnmt',
    name: 'GNMT + RL',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': 24.6, 'en-fr': 39.92 },
    flops: { 'en-de': 2.3e19, 'en-fr': 1.4e20 },
  },
  {
    key: 'convs2s',
    name: 'ConvS2S',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': 25.16, 'en-fr': 40.46 },
    flops: { 'en-de': 9.6e18, 'en-fr': 1.5e20 },
  },
  {
    key: 'moe',
    name: 'MoE',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': 26.03, 'en-fr': 40.56 },
    flops: { 'en-de': 2.0e19, 'en-fr': 1.2e20 },
  },
  {
    key: 'deep-att-ensemble',
    name: 'Deep-Att + PosUnk 集成',
    ensemble: true,
    transformer: false,
    bleu: { 'en-de': undefined, 'en-fr': 40.4 },
    flops: { 'en-de': undefined, 'en-fr': 8.0e20 },
  },
  {
    key: 'gnmt-ensemble',
    name: 'GNMT + RL 集成',
    ensemble: true,
    transformer: false,
    bleu: { 'en-de': 26.3, 'en-fr': 41.16 },
    flops: { 'en-de': 1.8e20, 'en-fr': 1.1e21 },
  },
  {
    key: 'convs2s-ensemble',
    name: 'ConvS2S 集成',
    ensemble: true,
    transformer: false,
    bleu: { 'en-de': 26.36, 'en-fr': 41.29 },
    flops: { 'en-de': 7.7e19, 'en-fr': 1.2e21 },
  },
  // 论文表 2 对 Transformer 只给了一格训练成本，英德、英法两列合用
  {
    key: 'base',
    name: 'Transformer base',
    ensemble: false,
    transformer: true,
    bleu: { 'en-de': 27.3, 'en-fr': 38.1 },
    flops: { 'en-de': 3.3e18, 'en-fr': 3.3e18 },
  },
  {
    key: 'big',
    name: 'Transformer big',
    ensemble: false,
    transformer: true,
    bleu: { 'en-de': 28.4, 'en-fr': 41.8 },
    flops: { 'en-de': 2.3e19, 'en-fr': 2.3e19 },
  },
];

export interface PlottedRow {
  readonly row: ResultRow;
  readonly bleu: number;
  readonly flops: number;
}

/** 某个语言对上既有 BLEU 又有训练成本的行，也就是能画进图里的点。 */
export function plottedRows(pair: LanguagePair): PlottedRow[] {
  const out: PlottedRow[] = [];
  for (const row of TABLE2) {
    const bleu = row.bleu[pair];
    const flops = row.flops[pair];
    if (bleu !== undefined && flops !== undefined) out.push({ row, bleu, flops });
  }
  return out;
}

/** 某个语言对上，Transformer 之外、有 BLEU 的最好成绩。 */
export function bestPrevious(pair: LanguagePair): { row: ResultRow; bleu: number } {
  let best: { row: ResultRow; bleu: number } | undefined;
  for (const row of TABLE2) {
    const bleu = row.bleu[pair];
    if (row.transformer || bleu === undefined) continue;
    if (best === undefined || bleu > best.bleu) best = { row, bleu };
  }
  if (best === undefined) throw new Error(`表 2 里没有 ${pair} 的对照模型`);
  return best;
}

/**
 * 论文 §6.1 估算训练成本的办法：训练时长 × GPU 块数 × 每块 GPU 的持续单精度算力。
 * 脚注给的算力（每秒万亿次，TFLOPS）：K80 2.8、K40 3.7、M40 6.0、P100 9.5。
 */
export const GPU_TFLOPS = { K80: 2.8, K40: 3.7, M40: 6.0, P100: 9.5 } as const;

export function trainingFlops(hours: number, gpus: number, tflops: number): number {
  return hours * 3600 * gpus * tflops * 1e12;
}

export function lookupRow(key: string): ResultRow {
  const row = TABLE2.find((r) => r.key === key);
  if (row === undefined) throw new Error(`表 2 里没有 ${key}`);
  return row;
}
