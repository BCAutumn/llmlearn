import { seededUniform } from './random';

/**
 * 近似去重的核心数学：n-gram 切块（shingling）、杰卡德相似度、MinHash 排列估计与 LSH 命中概率曲线。
 */

export interface JaccardResult {
  readonly shinglesA: readonly string[];
  readonly shinglesB: readonly string[];
  readonly shared: readonly string[];
  readonly onlyA: readonly string[];
  readonly onlyB: readonly string[];
  readonly intersectionSize: number;
  readonly unionSize: number;
  readonly similarity: number;
}

/**
 * 把中英文混合短句切成教学可读的词块序列：
 * 英文按连续字母数字成词（统一小写），汉字按单字切分，去掉标点与空白。
 */
export function tokenizeForShingles(text: string): readonly string[] {
  const matches = text.toLowerCase().match(/[a-z0-9]+|[\u4e00-\u9fff]/g);
  return matches ?? [];
}

/** 从词块序列提取去重后的连续 n 元组（保序返回，便于界面稳定展示）。 */
export function extractShingles(tokens: readonly string[], n: number): readonly string[] {
  if (n <= 0 || tokens.length < n) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (let i = 0; i <= tokens.length - n; i++) {
    const slice = tokens.slice(i, i + n);
    // 英文词之间补空格，纯汉字紧密拼接，便于读者直接看懂片段
    const isAscii = slice.every((t) => /^[a-z0-9]+$/.test(t));
    const shingle = isAscii ? slice.join(' ') : slice.join('');
    if (!seen.has(shingle)) {
      seen.add(shingle);
      result.push(shingle);
    }
  }
  return result;
}

/** 计算两段文本在给定 n-gram 长度下的杰卡德相似度与交并明细。 */
export function compareTextJaccard(textA: string, textB: string, n: number): JaccardResult {
  const shinglesA = extractShingles(tokenizeForShingles(textA), n);
  const shinglesB = extractShingles(tokenizeForShingles(textB), n);
  const setA = new Set(shinglesA);
  const setB = new Set(shinglesB);

  const shared = shinglesA.filter((s) => setB.has(s));
  const onlyA = shinglesA.filter((s) => !setB.has(s));
  const onlyB = shinglesB.filter((s) => !setA.has(s));
  const intersectionSize = shared.length;
  const unionSize = shared.length + onlyA.length + onlyB.length;
  const similarity = unionSize === 0 ? 0 : intersectionSize / unionSize;

  return {
    shinglesA,
    shinglesB,
    shared,
    onlyA,
    onlyB,
    intersectionSize,
    unionSize,
    similarity,
  };
}

/**
 * LSH 候选命中概率：把 b*r 个 MinHash 签名分成 b 条带、每条 r 行，
 * 杰卡德相似度为 s 的两篇文档至少有一条带完全一致的概率为 1 - (1 - s^r)^b。
 */
export function lshHitProbability(similarity: number, bands: number, rows: number): number {
  const s = Math.max(0, Math.min(1, similarity));
  return 1 - Math.pow(1 - Math.pow(s, rows), bands);
}

/**
 * LSH 工程中常用的经验近似阈值 t = (1 / b)^(1 / r)。
 * 当 b 较大时接近曲线最陡处，此处命中概率为 1 - (1 - 1/b)^b（随 b 增大趋近 1 - 1/e ≈ 63.2%）。
 */
export function lshApproxThreshold(bands: number, rows: number): number {
  return Math.pow(1 / bands, 1 / rows);
}

/**
 * LSH 命中曲线 P(s) = 1 - (1 - s^r)^b 的精确数学拐点（二阶导数等于 0 处）：
 * s_* = ((r - 1) / (b * r - 1))^(1 / r)，仅当 r > 1 且 b * r > 1 时存在。
 */
export function lshExactInflection(bands: number, rows: number): number | null {
  if (rows <= 1 || bands * rows <= 1) return null;
  return Math.pow((rows - 1) / (bands * rows - 1), 1 / rows);
}

/** 在 [0, 1] 上均匀采样 LSH 曲线点，供 LinePlot 绘制平滑曲线。 */
export function sampleLshCurve(
  bands: number,
  rows: number,
  steps = 100,
): readonly { readonly x: number; readonly y: number }[] {
  const points: { readonly x: number; readonly y: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const x = i / steps;
    points.push({ x, y: lshHitProbability(x, bands, rows) });
  }
  return points;
}

export interface MinHashTracePoint {
  readonly trial: number;
  readonly matches: number;
  readonly estimate: number;
}

/**
 * 对两个有限集合执行确定性随机排列实验：
 * 每次把并集 A ∪ B 随机洗牌，检查 A 与 B 中最靠前的元素是否相同，记录累计估计值轨迹。
 */
export function simulateMinHashConvergence(
  setA: readonly string[],
  setB: readonly string[],
  numTrials: number,
  seed: number,
): readonly MinHashTracePoint[] {
  const membershipA = new Set(setA);
  const membershipB = new Set(setB);
  const universe = [...new Set([...setA, ...setB])];
  const rand = seededUniform(seed);
  const trace: MinHashTracePoint[] = [];
  let matches = 0;

  for (let t = 1; t <= numTrials; t++) {
    // Fisher-Yates 洗牌模拟一次随机排列
    const order = [...universe];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = order[i];
      const target = order[j];
      if (tmp !== undefined && target !== undefined) {
        order[i] = target;
        order[j] = tmp;
      }
    }
    const firstA = order.find((item) => membershipA.has(item));
    const firstB = order.find((item) => membershipB.has(item));
    if (firstA !== undefined && firstA === firstB) {
      matches++;
    }
    trace.push({
      trial: t,
      matches,
      estimate: Number((matches / t).toFixed(6)),
    });
  }

  return trace;
}
