import { formatPercent } from '../../../../../design-system/viz/format';
import { lshHitProbability } from '../../../shared/math/minhash-lsh';

export interface DocumentPairPreset {
  readonly key: string;
  readonly label: string;
  readonly titleA: string;
  readonly textA: string;
  readonly titleB: string;
  readonly textB: string;
  readonly describe: (n: number, similarity: number) => string;
}

/** 四组教学示意文档对：覆盖手算小例、转载改抬头、电商模板与独立写作。 */
export const DOC_PAIR_PRESETS = [
  {
    key: 'hand-calc',
    label: '手算小例（改一词）',
    titleA: '文档 A',
    textA: 'The cat sat on mat.',
    titleB: '文档 B',
    textB: 'The dog sat on mat.',
    describe: (n, sim) =>
      `只把 cat 换成 dog：n = 2 时各切出 4 个二元组，共有 2 个、合并 6 个，相似度正好 2/6 ≈ 0.33。当前 n = ${n} 时相似度为 ${sim.toFixed(2)}——短句里调大 n 会让交集迅速减小。`,
  },
  {
    key: 'repost',
    label: '转载新闻（改抬头）',
    titleA: '原站报道',
    textA: '据气象台消息明晨起强冷空气南下气温将下降八度请市民注意防风保暖。',
    titleB: '转载网页',
    textB: '本网快讯明晨起强冷空气南下气温将下降八度请市民注意防风保暖欢迎关注。',
    describe: (n, sim) => {
      const pFineWeb = lshHitProbability(sim, 14, 8);
      return `全文哈希完全不同，精确去重会漏放它。但在 n = ${n} 时，杰卡德相似度为 ${sim.toFixed(2)}；若直接套用 FineWeb 默认的 LSH 参数（14 条带 × 8 行），撞桶概率约为 ${formatPercent(pFineWeb, 1)}——肉眼看起来像转载，算法在默认严格门槛下仍可能漏检，需要调宽阈值或结合子串去重。`;
    },
  },
  {
    key: 'template',
    label: '电商模板页',
    titleA: '商品页 A',
    textA: '全场满减包邮七天无理由退换货正品保障限时抢购蓝莓味酸奶买二送一。',
    titleB: '商品页 B',
    textB: '全场满减包邮七天无理由退换货正品保障限时抢购草莓味酸奶买二送一。',
    describe: (n, sim) => {
      const pFineWeb = lshHitProbability(sim, 14, 8);
      return `大量商品页套用同一套模板话术，只换了两个字；当前 n = ${n} 时相似度为 ${sim.toFixed(2)}，在 14 条带 × 8 行的 LSH 参数下撞桶概率约为 ${formatPercent(pFineWeb, 1)}。`;
    },
  },
  {
    key: 'independent',
    label: '同主题独立写',
    titleA: '文章 A',
    textA: '明天气温骤降出门记得添衣防寒。',
    titleB: '文章 B',
    textB: '寒潮即将抵达北方多地迎来大风降温。',
    describe: () =>
      '两篇都在写降温，但措辞彼此独立；连续 n 元组几乎没有交集，杰卡德相似度为 0，不会被误当成重复复制。',
  },
] as const satisfies readonly DocumentPairPreset[];

export function presetByKey(key: string): DocumentPairPreset {
  const found = DOC_PAIR_PRESETS.find((p) => p.key === key);
  return found ?? DOC_PAIR_PRESETS[0];
}
