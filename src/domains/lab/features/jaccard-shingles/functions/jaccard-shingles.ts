export interface DocumentPairPreset {
  readonly key: string;
  readonly label: string;
  readonly titleA: string;
  readonly textA: string;
  readonly titleB: string;
  readonly textB: string;
  readonly note: string;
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
    note: '只把 cat 换成 dog：n = 2 时各切出 4 个二元组，共有 2 个、合并 6 个，相似度正好 2/6 ≈ 0.33；调大 n 会看到重叠骤降。',
  },
  {
    key: 'repost',
    label: '转载新闻（改抬头）',
    titleA: '原站报道',
    textA: '据气象台消息明晨起强冷空气南下气温将下降八度请市民注意防风保暖。',
    titleB: '转载网页',
    textB: '本网快讯明晨起强冷空气南下气温将下降八度请市民注意防风保暖欢迎关注。',
    note: '全文哈希完全不同，精确去重会放过它；但核心正文几乎逐字照搬，切块后杰卡德相似度依然很高，近似去重能一眼揪出。',
  },
  {
    key: 'template',
    label: '电商模板页',
    titleA: '商品页 A',
    textA: '全场满减包邮七天无理由退换货正品保障限时抢购蓝莓味酸奶买二送一。',
    titleB: '商品页 B',
    textB: '全场满减包邮七天无理由退换货正品保障限时抢购草莓味酸奶买二送一。',
    note: '网页里最常见的重复来源之一：几万个商品页套同一套话术，只换了两个字，信息密度极低。',
  },
  {
    key: 'independent',
    label: '同主题独立写',
    titleA: '文章 A',
    textA: '明天气温骤降出门记得添衣防寒。',
    titleB: '文章 B',
    textB: '寒潮即将抵达北方多地迎来大风降温。',
    note: '两篇都在说降温，但措辞独立；连续 n 元组几乎没有交集，杰卡德相似度为 0，不会被误当成重复抄袭。',
  },
] as const satisfies readonly DocumentPairPreset[];

export function presetByKey(key: string): DocumentPairPreset {
  const found = DOC_PAIR_PRESETS.find((p) => p.key === key);
  return found ?? DOC_PAIR_PRESETS[0];
}
