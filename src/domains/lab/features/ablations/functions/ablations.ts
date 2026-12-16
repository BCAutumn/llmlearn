import type { LabelPlacement } from '../../../../../design-system/viz/LinePlot';

/**
 * Attention 论文表 3：在 base 模型上改动一个方面，看英德开发集 newstest2013 上的困惑度和 BLEU。
 * 困惑度按 BPE 词元计算；这一组实验用了束搜索，但没有做检查点平均（§6.2）。
 */

export type AblationGroup = 'A' | 'B' | 'C' | 'D' | 'E' | 'big';

/**
 * 表 3 左边的设置列。base 每格都写；改动的行和论文一样，只写印出来的格，空格表示和 base 相同。
 * 位置编码那一行（E）没有对应的列，不写。
 */
export interface Settings {
  readonly N?: number | undefined;
  readonly dModel?: number | undefined;
  readonly dff?: number | undefined;
  readonly h?: number | undefined;
  readonly dk?: number | undefined;
  readonly dv?: number | undefined;
  readonly pDrop?: number | undefined;
  readonly epsLs?: number | undefined;
  readonly trainSteps?: number | undefined;
}

/** 补全之后的设置：每一列都有值。 */
export type FullSettings = { readonly [K in keyof Settings]-?: number };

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
  readonly settings: Settings;
}

export const BASE: AblationRow = {
  key: 'base',
  group: 'base',
  label: 'base',
  change: 'base 模型',
  perplexity: 4.92,
  bleu: 25.8,
  millionParams: 65,
  settings: {
    N: 6,
    dModel: 512,
    dff: 2048,
    h: 8,
    dk: 64,
    dv: 64,
    pDrop: 0.1,
    epsLs: 0.1,
    trainSteps: 100_000,
  },
};

export const VARIANTS: readonly AblationRow[] = [
  {
    key: 'h1',
    group: 'A',
    label: '1 个头',
    change: '1 个头，每个头 512 维',
    perplexity: 5.29,
    bleu: 24.9,
    settings: { h: 1, dk: 512, dv: 512 },
  },
  {
    key: 'h4',
    group: 'A',
    label: '4 个头',
    change: '4 个头，每个头 128 维',
    perplexity: 5.0,
    bleu: 25.5,
    settings: { h: 4, dk: 128, dv: 128 },
  },
  {
    key: 'h16',
    group: 'A',
    label: '16 个头',
    change: '16 个头，每个头 32 维',
    perplexity: 4.91,
    bleu: 25.8,
    settings: { h: 16, dk: 32, dv: 32 },
  },
  {
    key: 'h32',
    group: 'A',
    label: '32 个头',
    change: '32 个头，每个头 16 维',
    perplexity: 5.01,
    bleu: 25.4,
    settings: { h: 32, dk: 16, dv: 16 },
  },
  {
    key: 'dk16',
    group: 'B',
    label: '键 16 维',
    change: '键的维度 dₖ 减到 16',
    perplexity: 5.16,
    bleu: 25.1,
    millionParams: 58,
    settings: { dk: 16 },
  },
  {
    key: 'dk32',
    group: 'B',
    label: '键 32 维',
    change: '键的维度 dₖ 减到 32',
    perplexity: 5.01,
    bleu: 25.4,
    millionParams: 60,
    settings: { dk: 32 },
  },
  {
    key: 'n2',
    group: 'C',
    label: 'N = 2',
    change: '编码器、解码器各 2 层',
    perplexity: 6.11,
    bleu: 23.7,
    millionParams: 36,
    settings: { N: 2 },
  },
  {
    key: 'n4',
    group: 'C',
    label: 'N = 4',
    change: '各 4 层',
    perplexity: 5.19,
    bleu: 25.3,
    millionParams: 50,
    settings: { N: 4 },
  },
  {
    key: 'n8',
    group: 'C',
    label: 'N = 8',
    change: '各 8 层',
    perplexity: 4.88,
    bleu: 25.5,
    millionParams: 80,
    settings: { N: 8 },
  },
  {
    key: 'd256',
    group: 'C',
    label: '向量 256 维',
    change: '向量维度 256（每个头 32 维）',
    perplexity: 5.75,
    bleu: 24.5,
    millionParams: 28,
    settings: { dModel: 256, dk: 32, dv: 32 },
  },
  {
    key: 'd1024',
    group: 'C',
    label: '向量 1024 维',
    change: '向量维度 1024（每个头 128 维）',
    perplexity: 4.66,
    bleu: 26.0,
    millionParams: 168,
    settings: { dModel: 1024, dk: 128, dv: 128 },
  },
  {
    key: 'ff1024',
    group: 'C',
    label: '前馈 1024',
    change: '前馈网络中间层 1024',
    perplexity: 5.12,
    bleu: 25.4,
    millionParams: 53,
    settings: { dff: 1024 },
  },
  {
    key: 'ff4096',
    group: 'C',
    label: '前馈 4096',
    change: '前馈网络中间层 4096',
    perplexity: 4.75,
    bleu: 26.2,
    millionParams: 90,
    settings: { dff: 4096 },
  },
  {
    key: 'drop0',
    group: 'D',
    label: '不用 dropout',
    change: '不用 dropout',
    perplexity: 5.77,
    bleu: 24.6,
    settings: { pDrop: 0 },
  },
  {
    key: 'drop2',
    group: 'D',
    label: 'dropout 0.2',
    change: 'dropout 0.2',
    perplexity: 4.95,
    bleu: 25.5,
    settings: { pDrop: 0.2 },
  },
  {
    key: 'ls0',
    group: 'D',
    label: '不用标签平滑',
    change: '不用标签平滑',
    perplexity: 4.67,
    bleu: 25.3,
    settings: { epsLs: 0 },
  },
  {
    key: 'ls2',
    group: 'D',
    label: '标签平滑 0.2',
    change: '标签平滑 0.2',
    perplexity: 5.47,
    bleu: 25.7,
    settings: { epsLs: 0.2 },
  },
  {
    key: 'learned',
    group: 'E',
    label: '可学习的位置',
    change: '把正弦位置编码换成可学习的位置嵌入',
    perplexity: 4.92,
    bleu: 25.7,
    settings: {},
  },
  {
    key: 'big',
    group: 'big',
    label: 'big',
    change: 'big 模型：向量维度 1024、前馈网络中间层 4096、16 个头、dropout 0.3，训练 30 万步',
    perplexity: 4.33,
    bleu: 26.4,
    millionParams: 213,
    settings: { N: 6, dModel: 1024, dff: 4096, h: 16, pDrop: 0.3, trainSteps: 300_000 },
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

/** 一行的完整设置：没印出来的格取 base 的值。 */
export function effectiveSettings(row: AblationRow): FullSettings {
  const base = BASE.settings;
  const pick = (value: number | undefined, fallback: number | undefined) => value ?? fallback ?? 0;
  return {
    N: pick(row.settings.N, base.N),
    dModel: pick(row.settings.dModel, base.dModel),
    dff: pick(row.settings.dff, base.dff),
    h: pick(row.settings.h, base.h),
    dk: pick(row.settings.dk, base.dk),
    dv: pick(row.settings.dv, base.dv),
    pDrop: pick(row.settings.pDrop, base.pDrop),
    epsLs: pick(row.settings.epsLs, base.epsLs),
    trainSteps: pick(row.settings.trainSteps, base.trainSteps),
  };
}

/** 和 base 不同的设置列。 */
export function changedSettings(row: AblationRow): (keyof Settings)[] {
  const mine = effectiveSettings(row);
  const base = effectiveSettings(BASE);
  const keys: (keyof Settings)[] = [
    'N',
    'dModel',
    'dff',
    'h',
    'dk',
    'dv',
    'pDrop',
    'epsLs',
    'trainSteps',
  ];
  return keys.filter((key) => mine[key] !== base[key]);
}

/** 选择分组的按钮上写的字。按钮的读屏名称就用它，和眼睛看到的一致。 */
export const GROUP_LABELS: Readonly<Record<AblationGroup, string>> = {
  A: '(A) 头数',
  B: '(B) 键的维度',
  C: '(C) 模型大小',
  D: '(D) 正则化',
  E: '(E) 位置编码',
  big: 'big',
};

/**
 * 图下的读法：先说这一组改了什么，再说论文的结论。引号里是论文原话的译文，其余是本书的读法。
 * 里面的数都能从表 3 的数据算出来，测试逐个核对。
 */
export const FINDINGS: Readonly<Record<AblationGroup, string>> = {
  A: '改变头数 h，同时让每个头的维度等于 512/h，总计算量不变（2.5 节讲过这一组）。论文说，单头比最好的设置低 0.9 BLEU，“头太多质量也会下降”；从表里看，32 个头时 BLEU 降到 25.4。',
  B: '只把键的维度 dₖ 减小，其余不变：16 维、32 维都不如 base。论文说，这说明判断两个位置相不相关“并不容易”，比点积更精细的打分方式“也许有好处”。',
  C: '层数 N、向量维度、前馈网络中间层的宽度，各自加大，困惑度都下降。论文说这“和预期一致，模型越大越好”。BLEU 有一个例外：层数从 6 加到 8，困惑度略降，BLEU 却低了 0.3；表里每个设置只有一个结果，这么小的差别不宜过度解读。',
  D: 'dropout 和标签平滑（2.9 节）。不用 dropout，困惑度和 BLEU 都明显变差，论文说 dropout “对避免过拟合很有帮助”。不用标签平滑，困惑度反而降到 4.67，BLEU 却降到 25.3；论文在 §5.4 说，标签平滑让模型“更不确定，困惑度变差，但准确率和 BLEU 提高了”。',
  E: '把正弦位置编码换成可学习的位置嵌入（2.6 节）。论文说结果和 base “几乎一样”：困惑度相同，BLEU 只差 0.1，在图上和 base 几乎重合。',
  big: 'big 模型一次改了好几处（向量维度 1024、前馈网络中间层 4096、16 个头、dropout 0.3），还多训练了 20 万步，是表里困惑度最低、BLEU 最高的一行。改了这么多处，差别就说不清该归到哪一处。',
};

/**
 * 每个点的名字往哪边写：第一个是按点的位置挑的，挨得近的两个点一个写上面、一个写下面；
 * 后面几个是备选，图变窄、第一个会压住别的点时，画图组件按顺序换。
 */
export const LABEL_PLACEMENTS: Readonly<Record<string, readonly LabelPlacement[]>> = {
  base: ['above', 'above-left', 'left'],
  h1: ['right', 'above-right', 'below-right'],
  h4: ['above-right', 'right', 'below-right'],
  h16: ['left', 'below-left', 'above-left'],
  h32: ['below-right', 'right', 'below'],
  dk16: ['right', 'below-right', 'above-right'],
  dk32: ['right', 'above-right', 'below-right'],
  n2: ['left', 'above-left', 'below-left'],
  n4: ['below-right', 'right', 'below'],
  n8: ['below', 'below-left', 'left'],
  d256: ['above', 'above-right', 'right'],
  d1024: ['below', 'below-left', 'left'],
  ff1024: ['above-left', 'left', 'below-left', 'below'],
  ff4096: ['above', 'above-left', 'left'],
  drop0: ['above', 'above-left', 'left'],
  drop2: ['right', 'below-right', 'above-right'],
  ls0: ['left', 'below-left', 'above-left'],
  ls2: ['above', 'above-right', 'right'],
  learned: ['below', 'below-right', 'right'],
  big: ['right', 'above-right', 'below-right'],
};
