import { GPT3_MIX_TABLE } from '../../../shared/data/corpus-specs';

export type MixTab = 'epochs' | 'annealing';

export const MIX_TABS = [
  { key: 'epochs', label: '配比与有效轮次（epoch）' },
  { key: 'annealing', label: 'Llama 3 退火效果对照' },
] as const;

export function isMixTab(key: string): key is MixTab {
  return key === 'epochs' || key === 'annealing';
}

export interface EpochRow {
  readonly key: string;
  readonly label: string;
  readonly tokensB: number;
  readonly weight: number;
  readonly epochs: number;
  readonly overFour: boolean;
}

/**
 * 以 GPT-3 表 2.2 的五个数据源池体积为基础，根据读者调出的总词元预算与
 * 维基百科 / WebText2 采样权重，实时算每个数据源的有效训练轮次 epoch = D * w / T。
 */
export function computeMixEpochs(
  totalTokensB: number,
  wikiPct: number,
  webtextPct: number,
): readonly EpochRow[] {
  const wikiW = wikiPct / 100;
  const webtextW = webtextPct / 100;
  // 其余三个来源按 GPT-3 原始相对比例（60 : 8 : 8）瓜分剩余权重
  const restW = Math.max(0.01, 1 - wikiW - webtextW);
  const ccW = restW * (60 / 76);
  const books1W = restW * (8 / 76);
  const books2W = restW * (8 / 76);

  const weights: Record<string, number> = {
    cc: ccW,
    webtext2: webtextW,
    books1: books1W,
    books2: books2W,
    wiki: wikiW,
  };

  return GPT3_MIX_TABLE.map((row) => {
    const w = weights[row.key] ?? 0;
    const epochs = (totalTokensB * w) / row.tokensB;
    return {
      key: row.key,
      label: row.label,
      tokensB: row.tokensB,
      weight: w,
      epochs,
      overFour: epochs > 4.0,
    };
  });
}

/** Llama 3（§3.1.3）在 50% 训练后的 8B 模型上做 40B 词元退火（30% 新高质数据 + 70% 默认配比）的提升。 */
export const LLAMA3_ANNEALING_GAINS = [
  {
    key: 'gsm8k-8b',
    label: '8B · GSM8K（小学数学）',
    gainPct: 24.0,
    note: '退火后暴涨 +24.0 个百分点',
  },
  {
    key: 'math-8b',
    label: '8B · MATH（竞赛数学）',
    gainPct: 6.4,
    note: '退火后提升 +6.4 个百分点',
  },
  {
    key: 'flagship-405b',
    label: '405B · 同类退火',
    gainPct: 0.3,
    note: '几乎无明显提升（模型本身已具备强推理与上下文学习能力）',
  },
] as const;
