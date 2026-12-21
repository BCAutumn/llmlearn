import { formatPercent } from '../../../../../design-system/viz/format';

export type GqaMode = 'mha' | 'gqa-4' | 'gqa-2' | 'mqa';

export interface GqaOption {
  readonly key: GqaMode;
  readonly label: string;
  readonly kvHeads: number;
  readonly shortName: string;
}

export const QUERY_HEADS = 8;

export const GQA_OPTIONS = [
  { key: 'mha', label: 'MHA（8 组 KV）', kvHeads: 8, shortName: 'MHA' },
  { key: 'gqa-4', label: 'GQA-4（4 组 KV）', kvHeads: 4, shortName: 'GQA-4' },
  { key: 'gqa-2', label: 'GQA-2（2 组 KV）', kvHeads: 2, shortName: 'GQA-2' },
  { key: 'mqa', label: 'MQA（1 组 KV）', kvHeads: 1, shortName: 'MQA' },
] as const satisfies readonly GqaOption[];

export const isGqaMode = (key: string): key is GqaMode => GQA_OPTIONS.some((o) => o.key === key);

export interface GqaMetrics {
  readonly queryHeads: number;
  readonly kvHeads: number;
  /** 每个 KV 头服务几个查询头 */
  readonly queriesPerKv: number;
  /** KV 缓存相对 MHA 的比例 */
  readonly kvCacheRatio: number;
  /** 注意力四个投影矩阵参数量相对 MHA（4d²）的比例：(2 + 2 * kv/q) / 4 */
  readonly attnParamRatio: number;
}

export function gqaMetrics(kvHeads: number, queryHeads = QUERY_HEADS): GqaMetrics {
  const kvCacheRatio = kvHeads / queryHeads;
  // W^Q 和 W^O 仍是 d×d，只有 W^K 和 W^V 缩小到 kvHeads / queryHeads
  const attnParamRatio = (2 + 2 * kvCacheRatio) / 4;
  return {
    queryHeads,
    kvHeads,
    queriesPerKv: queryHeads / kvHeads,
    kvCacheRatio,
    attnParamRatio,
  };
}

/** 给定查询头编号（0..q-1），返回它所属的 KV 组编号（0..kv-1）。 */
export function kvGroupOf(queryIndex: number, kvHeads: number, queryHeads = QUERY_HEADS): number {
  const groupSize = queryHeads / kvHeads;
  return Math.floor(queryIndex / groupSize);
}

export function describeGqa(option: GqaOption): string {
  const m = gqaMetrics(option.kvHeads);
  if (option.key === 'mha') {
    return `MHA：${m.queryHeads} 个查询头各自配一套键和值（共 8 组 KV），表达最自由，但每个词元都要存下全部 8 组键和值，缓存占满 100%。`;
  }
  if (option.key === 'mqa') {
    return `MQA：全部 ${m.queryHeads} 个查询头共用 1 组键和值，KV 缓存缩到原来的 1/${m.queriesPerKv}（${formatPercent(m.kvCacheRatio, 1)}），解码最省带宽，但只留 1 组键值容易损失一部分质量。`;
  }
  return `${option.shortName}：把 ${m.queryHeads} 个查询头分成 ${m.kvHeads} 组，每 ${m.queriesPerKv} 个查询头共用 1 组键和值。查询头数和输出维度不变，KV 缓存缩小为原来的 1/${m.queriesPerKv}（${formatPercent(m.kvCacheRatio, 0)}），注意力投影参数缩为原来的 ${formatPercent(m.attnParamRatio, 1)}。`;
}
