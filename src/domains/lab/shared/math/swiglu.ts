/**
 * SwiGLU 前馈网络（Shazeer，2020）：
 *   Swish_1(z) = z · σ(z)，σ(z) = 1 / (1 + e^(-z))
 *   FFN_SwiGLU(x) = (Swish_1(x W) ⊙ (x V)) W_2
 * 现代大模型（如 LLaMA 系列）普遍省去偏置项，这里也按无偏置写出。
 */
import { matmul, type Matrix, type Vector } from './linear-algebra';

export function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

export function swish(z: number, beta = 1): number {
  return z * sigmoid(beta * z);
}

export interface SwigluParams {
  readonly wGate: Matrix;
  readonly wUp: Matrix;
  readonly wDown: Matrix;
}

export interface SwigluSteps {
  /** 门控支路线性变换 x W */
  readonly gateLinear: number[];
  /** 门控支路过激活 Swish_1(x W) */
  readonly gateActivated: number[];
  /** 数值支路线性变换 x V */
  readonly upLinear: number[];
  /** 两路逐位相乘 Swish_1(x W) ⊙ (x V) */
  readonly gated: number[];
  /** 输出投影 (Swish_1(x W) ⊙ (x V)) W_2 */
  readonly output: number[];
}

export function swigluSteps(x: Vector, params: SwigluParams): SwigluSteps {
  const gateLinear = matmul([x], params.wGate)[0] ?? [];
  const gateActivated = gateLinear.map((v) => swish(v));
  const upLinear = matmul([x], params.wUp)[0] ?? [];
  const gated = gateActivated.map((g, i) => g * (upLinear[i] ?? Number.NaN));
  const output = matmul([gated], params.wDown)[0] ?? [];
  return { gateLinear, gateActivated, upLinear, gated, output };
}

/**
 * LLaMA 系列的 SwiGLU 中间层宽度计算：
 * 先按 4d 的 2/3（即 8d/3）基准，再乘可选倍率（Llama 3 8B/70B 为 1.3，405B 为 1.2），最后向上取整到 multipleOf 的倍数。
 */
export function roundUpToMultiple(value: number, multipleOf: number): number {
  return multipleOf * Math.ceil(value / multipleOf);
}

export function llamaSwigluWidth(dModel: number, multipleOf = 256, multiplier = 1): number {
  const base = Math.floor((2 * (4 * dModel)) / 3);
  return roundUpToMultiple(Math.floor(base * multiplier), multipleOf);
}
