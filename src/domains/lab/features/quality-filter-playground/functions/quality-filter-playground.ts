export type FilterStrategy = 'c4' | 'gopher' | 'edu';

export const FILTER_STRATEGIES = [
  { key: 'c4', label: 'C4 规则筛子' },
  { key: 'gopher', label: 'Gopher 规则筛子' },
  { key: 'edu', label: '教育分类器打分' },
] as const;

export interface SampleWebDoc {
  readonly key: string;
  readonly title: string;
  readonly kind: 'valuable' | 'noise';
  readonly excerpt: string;
  /** C4 规则判定结果与原因（null 表示通过）。 */
  readonly c4RejectReason: string | null;
  /** Gopher 规则判定结果与原因（null 表示通过）。 */
  readonly gopherRejectReason: string | null;
  /** 示意教育价值分（0–5 分制，对照 FineWeb-Edu 打分体系）。 */
  readonly eduScore: number;
  readonly eduComment: string;
}

/**
 * 8 条教学示意网页样本，专门体现规则过滤与模型打分各自的“误杀”与“漏网之鱼”。
 */
export const SAMPLE_WEB_DOCS = [
  {
    key: 'physics',
    title: '科普文章：牛顿冷却定律',
    kind: 'valuable',
    excerpt:
      '一杯热水放在室温下，降温速率与它和环境的温差成正比。这意味着刚开始凉得最快，越接近室温降温越慢。',
    c4RejectReason: null,
    gopherRejectReason: null,
    eduScore: 4.5,
    eduComment: '概念清晰、推理完整',
  },
  {
    key: 'python-tut',
    title: '编程教程：字典计数示例',
    kind: 'valuable',
    excerpt: '统计词频最直观的写法是用花括号建表：counts = {}，遍历每个词后把对应计数加一。',
    c4RejectReason: '页面含花括号 {（C4 整页删）',
    gopherRejectReason: null,
    eduScore: 4.2,
    eduComment: '高教学价值代码讲解',
  },
  {
    key: 'poem',
    title: '现代诗与歌词摘录',
    kind: 'valuable',
    excerpt: '风从海面吹过码头\n灯塔在雾里一明一灭\n远处汽笛拉长了夜色',
    c4RejectReason: '各行缺少结尾标点（被删行后不足 3 句）',
    gopherRejectReason: null,
    eduScore: 2.6,
    eduComment: '文学创作，非教学说明文',
  },
  {
    key: 'eli5',
    title: '科普问答：为什么天空是蓝色的？',
    kind: 'valuable',
    excerpt:
      '太阳光其实是七种颜色混在一起。蓝光波长短，撞上空气分子更容易向四面八方散射，所以我们抬头满眼都是蓝光。',
    c4RejectReason: null,
    gopherRejectReason: null,
    eduScore: 3.9,
    eduComment: '通俗解释因果机制',
  },
  {
    key: 'seo-spam',
    title: '语法工整的 SEO 营销水文',
    kind: 'noise',
    excerpt:
      '选购优质家用咖啡机时，品牌口碑非常重要。市面上有很多优秀的产品可供挑选，大家可以根据预算对比后再做决定。',
    c4RejectReason: null,
    gopherRejectReason: null,
    eduScore: 1.1,
    eduComment: '车轱辘话，信息密度极低',
  },
  {
    key: 'bullets',
    title: '网站导航与菜单清单',
    kind: 'noise',
    excerpt: '• 首页推荐\n• 今日热榜\n• 会员中心\n• 联系客服\n• 隐私政策',
    c4RejectReason: '行尾无标点且每行不足 5 词',
    gopherRejectReason: '项目符号开头行 > 90%',
    eduScore: 0.3,
    eduComment: '纯页面菜单噪声',
  },
  {
    key: 'truncated',
    title: '被截断的新闻聚合摘要',
    kind: 'noise',
    excerpt: '央行今日宣布下调存款准备金率...\n点击展开阅读全文...\n更多财经快讯请登录查看...',
    c4RejectReason: '残缺短句与结尾省略号',
    gopherRejectReason: '省略号结尾行 > 30%',
    eduScore: 1.2,
    eduComment: '内容残缺，缺少有效信息',
  },
  {
    key: 'js-banner',
    title: '浏览器报错与占位模板页',
    kind: 'noise',
    excerpt: 'Please enable JavaScript to view this site. Lorem ipsum dolor sit amet.',
    c4RejectReason: '含 JavaScript 提示与 lorem ipsum',
    gopherRejectReason: '正文不足 50 词',
    eduScore: 0.1,
    eduComment: '纯模板故障页',
  },
] as const satisfies readonly SampleWebDoc[];

export function isFilterStrategy(key: string): key is FilterStrategy {
  return key === 'c4' || key === 'gopher' || key === 'edu';
}

export interface FilterDecision {
  readonly kept: boolean;
  readonly reason: string;
}

export function evaluateDoc(
  doc: SampleWebDoc,
  strategy: FilterStrategy,
  eduThreshold: number,
): FilterDecision {
  if (strategy === 'c4') {
    return doc.c4RejectReason === null
      ? { kept: true, reason: '通过 C4 全部格式规则' }
      : { kept: false, reason: doc.c4RejectReason };
  }
  if (strategy === 'gopher') {
    return doc.gopherRejectReason === null
      ? { kept: true, reason: '通过 Gopher 统计规则' }
      : { kept: false, reason: doc.gopherRejectReason };
  }
  const kept = doc.eduScore >= eduThreshold;
  return {
    kept,
    reason: `教育分 ${doc.eduScore.toFixed(1)}（${doc.eduComment}）`,
  };
}

export function summarizeDecisions(
  strategy: FilterStrategy,
  eduThreshold: number,
): {
  readonly keptTotal: number;
  readonly keptValuable: number;
  readonly totalValuable: number;
  readonly leakedNoise: number;
  readonly falseDrops: number;
} {
  let keptTotal = 0;
  let keptValuable = 0;
  let totalValuable = 0;
  let leakedNoise = 0;
  let falseDrops = 0;

  for (const doc of SAMPLE_WEB_DOCS) {
    const decision = evaluateDoc(doc, strategy, eduThreshold);
    if (doc.kind === 'valuable') totalValuable++;
    if (decision.kept) {
      keptTotal++;
      if (doc.kind === 'valuable') keptValuable++;
      else leakedNoise++;
    } else if (doc.kind === 'valuable') {
      falseDrops++;
    }
  }

  return { keptTotal, keptValuable, totalValuable, leakedNoise, falseDrops };
}
