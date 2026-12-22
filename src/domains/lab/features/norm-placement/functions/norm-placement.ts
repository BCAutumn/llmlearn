/**
 * 后置归一化（Post-LN）与前置归一化（Pre-LN）的玩具深度堆叠模拟。
 *
 * 复现 Xiong 等人（2020）定理 1 与图 3 的核心现象：
 * 构造一个 d = 16 维的玩具残差堆叠，每个子层是两层零均值迷你前馈网络 W₂ ReLU(W₁ u)：
 * - Post-LN: h_l = RMSNorm(h_{l-1} + W₂ ReLU(W₁ h_{l-1}))
 * - Pre-LN:  h_l = h_{l-1} + W₂ ReLU(W₁ RMSNorm(h_{l-1}))，顶层最后补一次 RMSNorm(h_N)
 *
 * 随着总层数 L 从 2 增加到 24，精确计算顶层（第 L 层）输出矩阵 W₂ 的梯度大小与末层残差流长度：
 * - Post-LN 的顶层梯度几乎不随层数 L 缩小，始终保持在高位；
 * - Pre-LN 的顶层梯度随层数按 1/√L 下降，而末层残差流长度按 √L 增长（需要末层补一次归一化）。
 */
import { formatNumber } from '../../../../../design-system/viz/format';
import { seededNormal } from '../../../shared/math/random';
import { rmsNorm, rootMeanSquare } from '../../../shared/math/rms-norm';

export type NormMode = 'post-ln' | 'pre-ln';

export const NORM_MODES = [
  { key: 'post-ln', label: 'Post-LN（2017 原始接法）' },
  { key: 'pre-ln', label: 'Pre-LN（现代接法）' },
] as const satisfies readonly { readonly key: NormMode; readonly label: string }[];

export const isNormMode = (key: string): key is NormMode => NORM_MODES.some((m) => m.key === key);

export const DEPTH_STEPS = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24] as const;
export const MIN_DEPTH = 2;
export const MAX_DEPTH = 24;

const DIM = 16;
const SUBLAYER_SCALE = 0.7;
const TRIALS = 24;

function vecNorm(v: readonly number[]): number {
  let s = 0;
  for (const x of v) s += x * x;
  return Math.sqrt(s);
}

function matVec(m: readonly (readonly number[])[], v: readonly number[]): number[] {
  return m.map((row) => {
    let sum = 0;
    for (let j = 0; j < v.length; j++) sum += (row[j] ?? 0) * (v[j] ?? 0);
    return sum;
  });
}

/**
 * y = RMSNorm(u) = u / r，给定上游梯度 g = ∂L/∂y，
 * 精确反传得 ∂L/∂u = (1/r) (g − (1/d)(y · g) y)。
 */
function rmsNormBackward(u: readonly number[], gradOut: readonly number[]): number[] {
  const r = rootMeanSquare(u);
  if (r === 0) return u.map(() => 0);
  const y = u.map((v) => v / r);
  let dotYG = 0;
  for (let i = 0; i < y.length; i++) dotYG += (y[i] ?? 0) * (gradOut[i] ?? 0);
  const coeff = dotYG / u.length;
  return gradOut.map((g, i) => (g - coeff * (y[i] ?? 0)) / r);
}

export interface DepthPoint {
  readonly depth: number;
  /** Post-LN 在深度 L 时的顶层（第 L 层）W₂ 梯度大小 */
  readonly postTopGrad: number;
  /** Pre-LN 在深度 L 时的顶层（第 L 层）W₂ 梯度大小 */
  readonly preTopGrad: number;
  /** Post-LN 末层输出向量长度（恒为 √DIM） */
  readonly postResidualNorm: number;
  /** Pre-LN 在送入末层归一化前的残差流长度 */
  readonly preResidualNorm: number;
}

/** 一次前向跑完 1..MAX_DEPTH 全部层，并在每个偶数深度记录顶层 W₂ 的精确梯度大小。 */
function computeDepthCurve(): readonly DepthPoint[] {
  const postGradSum = new Map<number, number>();
  const preGradSum = new Map<number, number>();
  const postResSum = new Map<number, number>();
  const preResSum = new Map<number, number>();
  for (const d of DEPTH_STEPS) {
    postGradSum.set(d, 0);
    preGradSum.set(d, 0);
    postResSum.set(d, 0);
    preResSum.set(d, 0);
  }

  const std1 = Math.sqrt(2 / DIM);
  const std2 = SUBLAYER_SCALE / Math.sqrt(DIM);

  for (let t = 0; t < TRIALS; t++) {
    const rand = seededNormal(3401 + t * 97);
    const x0 = rmsNorm(Array.from({ length: DIM }, () => rand()));
    const rawG = Array.from({ length: DIM }, () => rand());
    const gNorm = vecNorm(rawG);
    const topGrad = rawG.map((v) => (gNorm === 0 ? 0 : v / gNorm));

    let hPost = x0;
    let hPre = x0;
    for (let l = 1; l <= MAX_DEPTH; l++) {
      const w1 = Array.from({ length: DIM }, () =>
        Array.from({ length: DIM }, () => rand() * std1),
      );
      const w2 = Array.from({ length: DIM }, () =>
        Array.from({ length: DIM }, () => rand() * std2),
      );

      // Post-LN 第 l 层
      const aPost = matVec(w1, hPost).map((v) => Math.max(0, v));
      const subPost = matVec(w2, aPost);
      const preNormPost = hPost.map((v, i) => v + (subPost[i] ?? 0));
      hPost = rmsNorm(preNormPost);

      // Pre-LN 第 l 层
      const normedPre = rmsNorm(hPre);
      const aPre = matVec(w1, normedPre).map((v) => Math.max(0, v));
      const subPre = matVec(w2, aPre);
      hPre = hPre.map((v, i) => v + (subPre[i] ?? 0));

      if (postGradSum.has(l)) {
        // 若网络到此层（总深度 l）结束，顶层 W₂ 的精确梯度范数为 ‖g_top‖ · ‖a‖
        const gPostTop = rmsNormBackward(preNormPost, topGrad);
        const gPreTop = rmsNormBackward(hPre, topGrad);
        postGradSum.set(l, (postGradSum.get(l) ?? 0) + vecNorm(gPostTop) * vecNorm(aPost));
        preGradSum.set(l, (preGradSum.get(l) ?? 0) + vecNorm(gPreTop) * vecNorm(aPre));
        postResSum.set(l, (postResSum.get(l) ?? 0) + vecNorm(hPost));
        preResSum.set(l, (preResSum.get(l) ?? 0) + vecNorm(hPre));
      }
    }
  }

  // 定点数舍入到 6 位小数，确保 Node SSR 与各浏览器引擎拿到比特级一致的曲线数值
  const round6 = (v: number): number => Number(v.toFixed(6));

  return DEPTH_STEPS.map((depth) => ({
    depth,
    postTopGrad: round6((postGradSum.get(depth) ?? 0) / TRIALS),
    preTopGrad: round6((preGradSum.get(depth) ?? 0) / TRIALS),
    postResidualNorm: round6((postResSum.get(depth) ?? 0) / TRIALS),
    preResidualNorm: round6((preResSum.get(depth) ?? 0) / TRIALS),
  }));
}

/** 固定种子预计算的全深度曲线（2..24 层），拖动滑块直接读取，避免重复计算。 */
export const DEPTH_CURVE: readonly DepthPoint[] = computeDepthCurve();

export function pointAtDepth(depth: number): DepthPoint {
  return (
    DEPTH_CURVE.find((p) => p.depth === depth) ??
    DEPTH_CURVE[0] ?? {
      depth,
      postTopGrad: 0,
      preTopGrad: 0,
      postResidualNorm: Math.sqrt(DIM),
      preResidualNorm: Math.sqrt(DIM),
    }
  );
}

export function describeNormPlacement(mode: NormMode, point: DepthPoint): string {
  const ratioPct = point.postTopGrad === 0 ? 0 : (point.preTopGrad / point.postTopGrad) * 100;
  if (mode === 'post-ln') {
    return `Post-LN（${point.depth} 层）：残差主干每层都被归一化截断，顶层参数梯度始终维持在 ${formatNumber(point.postTopGrad, 2)} 左右，不随层数变深而缩小；初始学习率稍大，靠近输出端的参数就容易失稳，因此离不开学习率预热。`;
  }
  return `Pre-LN（${point.depth} 层）：残差主干一路直通，顶层参数梯度降到 ${formatNumber(point.preTopGrad, 2)}（约为同深度 Post-LN 的 ${formatNumber(ratioPct, 0)}%），网络越深初始梯度越温和；但进入末层归一化前，残差流长度已累加到 ${formatNumber(point.preResidualNorm, 2)}（Post-LN 恒为 ${formatNumber(point.postResidualNorm, 2)}），所以所有层结束后必须额外补一次归一化。`;
}
