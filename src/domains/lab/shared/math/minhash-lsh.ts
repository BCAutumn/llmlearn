/**
 * 近似去重的核心数学：n-gram 切块（shingling）、杰卡德相似度与 LSH 命中概率曲线。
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

/** LSH S 型曲线的近似拐点阈值 t ≈ (1 / b)^(1 / r)，曲线在此处最陡。 */
export function lshInflectionThreshold(bands: number, rows: number): number {
  return Math.pow(1 / bands, 1 / rows);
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
