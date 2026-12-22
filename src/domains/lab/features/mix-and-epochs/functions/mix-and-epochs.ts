import { GPT3_MIX_TABLE, RUNNING_CASE_LEDGER } from '../../../shared/data/corpus-specs';

export type MixTab = 'epochs' | 'ledger' | 'annealing';

export const MIX_TABS = [
  { key: 'epochs', label: 'GPT-3 池配比与轮次' },
  { key: 'ledger', label: '全章小账单（2,000 万词元）' },
  { key: 'annealing', label: 'Llama 3 退火效果对照' },
] as const;

export function isMixTab(key: string): key is MixTab {
  return key === 'epochs' || key === 'ledger' || key === 'annealing';
}

export type EpochBand = 'near-unique' | 'diminishing' | 'high-repeat';

export interface EpochRow {
  readonly key: string;
  readonly label: string;
  readonly tokensB: number;
  readonly weight: number;
  readonly epochs: number;
  readonly band: EpochBand;
}

export function classifyEpochBand(epochs: number): EpochBand {
  if (epochs <= 4) return 'near-unique';
  if (epochs <= 16) return 'diminishing';
  return 'high-repeat';
}

export function epochBandLabel(band: EpochBand): string {
  if (band === 'near-unique') return '≤4 轮';
  if (band === 'diminishing') return '4–16 轮（边际递减）';
  return '>16 轮（高重复）';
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
      band: classifyEpochBand(epochs),
    };
  });
}

/** 计算全章贯穿小账单（清洗后 1,000 万词元）在给定总训练预算（默认 2,000 万词元）下各池的训练轮次。 */
export function computeLedgerEpochs(totalTokensM: number): readonly {
  readonly key: string;
  readonly label: string;
  readonly cleanTokensM: number;
  readonly weight: number;
  readonly assignedM: number;
  readonly epochs: number;
  readonly band: EpochBand;
}[] {
  return RUNNING_CASE_LEDGER.map((row) => {
    const assignedM = totalTokensM * row.weight;
    const epochs = assignedM / row.cleanTokensM;
    return {
      key: row.key,
      label: row.label,
      cleanTokensM: row.cleanTokensM,
      weight: row.weight,
      assignedM,
      epochs,
      band: classifyEpochBand(epochs),
    };
  });
}

/** Llama 3（§3.1.3、§3.4.3）预训练末尾定向退火在数学验证集上的提升对比（保留原报告百分比表述）。 */
export const LLAMA3_ANNEALING_GAINS = [
  {
    key: 'gsm8k-8b',
    label: '8B · GSM8K（小学数学）',
    gainPct: 24.0,
    note: '原报告称末尾退火提升 +24.0%',
  },
  {
    key: 'math-8b',
    label: '8B · MATH（竞赛数学）',
    gainPct: 6.4,
    note: '原报告称末尾退火提升 +6.4%',
  },
  {
    key: 'flagship-405b',
    label: '405B · 同类退火',
    gainPct: 0,
    note: '额外提升微弱（作者推测与其主训练后已有较强推理与上下文学习能力有关）',
  },
] as const;
