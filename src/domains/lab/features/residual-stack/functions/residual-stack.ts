/**
 * 把同一个向量送进一摞层，比较三种接法：
 *   直接替换      x ← Sublayer(x)
 *   残差连接      x ← x + Sublayer(x)
 *   残差 + 归一化 x ← LayerNorm(x + Sublayer(x))，也就是论文的接法
 * 为了只看“接法”本身，每层的子层都用一个随机矩阵代替：Sublayer(x) = s · x Wₗ。
 * Wₗ 的元素是均值 0、方差 1/d 的正态随机数，这样 x Wₗ 的长度和 x 差不多；s 是“每层改动的幅度”。
 * 真实的子层是注意力和前馈网络，不是一个随机矩阵；这里只演示数值随层数怎样变化。
 */
import { layerNorm } from '../../../shared/math/layer-norm';
import { dot, matmul, norm, type Matrix } from '../../../shared/math/linear-algebra';
import { seededNormal } from '../../../shared/math/random';

export type StackMode = 'plain' | 'residual' | 'residual-norm';

export const DIM = 8;
export const MAX_LAYERS = 24;

const normal = seededNormal(2017);
/** 输入向量：取一位小数的示意数值。 */
export const INPUT: number[] = Array.from({ length: DIM }, () => Math.round(normal() * 10) / 10);

const WEIGHTS: Matrix[] = Array.from({ length: MAX_LAYERS }, () =>
  Array.from({ length: DIM }, () => Array.from({ length: DIM }, () => normal() / Math.sqrt(DIM))),
);

function sublayer(x: readonly number[], layer: number, strength: number): number[] {
  const w = WEIGHTS[layer];
  if (w === undefined) throw new Error(`最多 ${MAX_LAYERS} 层：${layer + 1}`);
  return (matmul([x], w)[0] ?? []).map((v) => v * strength);
}

/** 返回第 0 层（输入）到第 layers 层的向量，一行一层。 */
export function runStack(mode: StackMode, layers: number, strength: number): number[][] {
  const rows = [INPUT];
  for (let l = 0; l < layers; l++) {
    const x = rows[l] ?? INPUT;
    const change = sublayer(x, l, strength);
    const next =
      mode === 'plain'
        ? change
        : mode === 'residual'
          ? x.map((v, i) => v + (change[i] ?? 0))
          : layerNorm(x.map((v, i) => v + (change[i] ?? 0)));
    rows.push(next);
  }
  return rows;
}

/** 两个向量方向有多接近：余弦相似度，1 表示方向相同，0 表示垂直；有一个是零向量时记为 0。 */
export function cosine(a: readonly number[], b: readonly number[]): number {
  const n = norm(a) * norm(b);
  return n === 0 ? 0 : dot(a, b) / n;
}

/** 相邻两层向量的余弦相似度的平均值：越接近 1，说明每层只是小改；接近 0，说明每层都重写了方向。 */
export function averageStepSimilarity(rows: readonly (readonly number[])[]): number {
  if (rows.length < 2) return 1;
  const sims = rows.slice(1).map((row, l) => cosine(rows[l] ?? [], row));
  return sims.reduce((sum, v) => sum + v, 0) / sims.length;
}

const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const superscript = (n: number) =>
  (n < 0 ? '⁻' : '') +
  String(Math.abs(n))
    .split('')
    .map((d) => SUPERSCRIPTS[Number(d)] ?? d)
    .join('');

/** 向量长度的读数：特别小或特别大时写成 a × 10ⁿ，免得一长串 0。 */
export function formatMagnitude(value: number): string {
  if (value === 0) return '0';
  if (value >= 0.01 && value < 1000) return value.toFixed(2);
  const exponent = Math.floor(Math.log10(value));
  const mantissa = value / 10 ** exponent;
  return `${mantissa.toFixed(1)} × 10${superscript(exponent)}`;
}
