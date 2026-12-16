import { formatNumber, formatScientific } from '../../../../../design-system/viz/format';

/**
 * Attention 论文表 2：newstest2014 上的 BLEU 和训练成本（浮点运算次数）。
 * 空着的格子论文没有给数，这里记为 undefined，图里就不画那个点。
 * BLEU 照论文印出来的字符串存（26.30 不写成 26.3）：各篇论文报告的小数位数不同，显示时照原样。
 */

export type LanguagePair = 'en-de' | 'en-fr';

export interface ResultRow {
  readonly key: string;
  /** 论文表里的写法。 */
  readonly name: string;
  readonly ensemble: boolean;
  readonly transformer: boolean;
  readonly bleu: Readonly<Record<LanguagePair, string | undefined>>;
  readonly flops: Readonly<Record<LanguagePair, number | undefined>>;
}

export const TABLE2: readonly ResultRow[] = [
  {
    key: 'bytenet',
    name: 'ByteNet',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': '23.75', 'en-fr': undefined },
    flops: { 'en-de': undefined, 'en-fr': undefined },
  },
  {
    key: 'deep-att',
    name: 'Deep-Att + PosUnk',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': undefined, 'en-fr': '39.2' },
    flops: { 'en-de': undefined, 'en-fr': 1.0e20 },
  },
  {
    key: 'gnmt',
    name: 'GNMT + RL',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': '24.6', 'en-fr': '39.92' },
    flops: { 'en-de': 2.3e19, 'en-fr': 1.4e20 },
  },
  {
    key: 'convs2s',
    name: 'ConvS2S',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': '25.16', 'en-fr': '40.46' },
    flops: { 'en-de': 9.6e18, 'en-fr': 1.5e20 },
  },
  {
    key: 'moe',
    name: 'MoE',
    ensemble: false,
    transformer: false,
    bleu: { 'en-de': '26.03', 'en-fr': '40.56' },
    flops: { 'en-de': 2.0e19, 'en-fr': 1.2e20 },
  },
  {
    key: 'deep-att-ensemble',
    name: 'Deep-Att + PosUnk 集成',
    ensemble: true,
    transformer: false,
    bleu: { 'en-de': undefined, 'en-fr': '40.4' },
    flops: { 'en-de': undefined, 'en-fr': 8.0e20 },
  },
  {
    key: 'gnmt-ensemble',
    name: 'GNMT + RL 集成',
    ensemble: true,
    transformer: false,
    bleu: { 'en-de': '26.30', 'en-fr': '41.16' },
    flops: { 'en-de': 1.8e20, 'en-fr': 1.1e21 },
  },
  {
    key: 'convs2s-ensemble',
    name: 'ConvS2S 集成',
    ensemble: true,
    transformer: false,
    bleu: { 'en-de': '26.36', 'en-fr': '41.29' },
    flops: { 'en-de': 7.7e19, 'en-fr': 1.2e21 },
  },
  // 论文表 2 对 Transformer 只给了一格训练成本，英德、英法两列合用
  {
    key: 'base',
    name: 'Transformer base',
    ensemble: false,
    transformer: true,
    bleu: { 'en-de': '27.3', 'en-fr': '38.1' },
    flops: { 'en-de': 3.3e18, 'en-fr': 3.3e18 },
  },
  {
    key: 'big',
    name: 'Transformer big',
    ensemble: false,
    transformer: true,
    bleu: { 'en-de': '28.4', 'en-fr': '41.8' },
    flops: { 'en-de': 2.3e19, 'en-fr': 2.3e19 },
  },
];

/** 某一格的 BLEU：数值用来比大小、算差，文字照论文的写法显示。 */
export interface BleuCell {
  readonly bleu: number;
  readonly bleuText: string;
}

export interface PlottedRow extends BleuCell {
  readonly row: ResultRow;
  readonly flops: number;
}

/** 论文写的小数位数：26.30 是两位，28.4 是一位。 */
export function decimalsOf(text: string): number {
  return text.split('.')[1]?.length ?? 0;
}

export function bleuCell(row: ResultRow, pair: LanguagePair): BleuCell | undefined {
  const bleuText = row.bleu[pair];
  return bleuText === undefined ? undefined : { bleu: Number(bleuText), bleuText };
}

/** 某个语言对上既有 BLEU 又有训练成本的行，也就是能画进图里的点。 */
export function plottedRows(pair: LanguagePair): PlottedRow[] {
  const out: PlottedRow[] = [];
  for (const row of TABLE2) {
    const cell = bleuCell(row, pair);
    const flops = row.flops[pair];
    if (cell !== undefined && flops !== undefined) out.push({ row, ...cell, flops });
  }
  return out;
}

/** 某个语言对上，Transformer 之外、有 BLEU 的最好成绩。 */
export function bestPrevious(pair: LanguagePair): BleuCell & { readonly row: ResultRow } {
  let best: (BleuCell & { readonly row: ResultRow }) | undefined;
  for (const row of TABLE2) {
    const cell = bleuCell(row, pair);
    if (row.transformer || cell === undefined) continue;
    if (best === undefined || cell.bleu > best.bleu) best = { row, ...cell };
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

/** “是 base 的几倍”：10 倍以上取整，1 到 10 倍留一位小数，不到 1 倍留两位。 */
function times(ratio: number): string {
  if (ratio >= 10) return `${Math.round(ratio)} 倍`;
  return `${formatNumber(ratio, ratio >= 1 ? 1 : 2)} 倍`;
}

// 表里的训练成本只有两位有效数字，比值离 1 不到这么多就算一样多
const SAME_COST = 0.005;

/**
 * 训练成本和两个 Transformer 比。和其中一个一样多时（英德的 GNMT + RL 和 big 都是 2.3 × 10¹⁹），
 * 写“和 big 一样多”，不写“是 big 的一样多”。
 */
export function costComparison(flops: number, baseFlops: number, bigFlops: number): string {
  const vsBase = flops / baseFlops;
  const vsBig = flops / bigFlops;
  const same = (ratio: number) => Math.abs(ratio - 1) < SAME_COST;
  if (same(vsBase)) return `训练成本和 Transformer base 一样多，是 big 的 ${times(vsBig)}`;
  if (same(vsBig)) return `训练成本是 Transformer base 的 ${times(vsBase)}，和 big 一样多`;
  return `训练成本是 Transformer base 的 ${times(vsBase)}、big 的 ${times(vsBig)}`;
}

/** 两个 BLEU 的差，小数位数取两者里多的那个：26.36 和 28.4 差 2.04，24.6 和 27.3 差 2.7。 */
export function bleuGap(other: BleuCell, transformer: BleuCell): string {
  const digits = Math.max(decimalsOf(other.bleuText), decimalsOf(transformer.bleuText));
  const gap = other.bleu - transformer.bleu;
  if (Math.abs(gap) < 0.5 * 10 ** -digits) return '一样';
  return `${gap > 0 ? '高' : '低'} ${formatNumber(Math.abs(gap), digits)}`;
}

function transformerPoint(pair: LanguagePair, key: 'base' | 'big'): PlottedRow {
  const point = plottedRows(pair).find((p) => p.row.key === key);
  if (point === undefined) throw new Error(`${key} 在 ${pair} 上没有数`);
  return point;
}

/** 选中的对照模型和两个 Transformer 比：BLEU 照论文的写法，成本说成几倍。 */
export function describeChoice(pair: LanguagePair, chosen: PlottedRow): string {
  const base = transformerPoint(pair, 'base');
  const big = transformerPoint(pair, 'big');
  return `${chosen.row.name}：BLEU ${chosen.bleuText}，训练成本 ${formatScientific(chosen.flops)} 次浮点运算。${costComparison(chosen.flops, base.flops, big.flops)}；BLEU 比 base ${bleuGap(chosen, base)}，比 big ${bleuGap(chosen, big)}。`;
}
