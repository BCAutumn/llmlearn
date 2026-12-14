/**
 * 逐位置前馈网络，论文 §3.3：FFN(x) = max(0, x W₁ + b₁) W₂ + b₂。
 * x 是一个词的行向量；对一整句话，就是每一行各算一遍，用的是同一组参数。
 */
import { matmul, type Matrix, type Vector } from './linear-algebra';

export function relu(values: Vector): number[] {
  return values.map((v) => Math.max(0, v));
}

export interface FeedForwardParams {
  readonly w1: Matrix;
  readonly b1: Vector;
  readonly w2: Matrix;
  readonly b2: Vector;
}

export interface FeedForwardSteps {
  /** x W₁ + b₁：中间层，ReLU 之前 */
  readonly hidden: number[];
  /** max(0, x W₁ + b₁)：ReLU 之后 */
  readonly activated: number[];
  /** 再乘 W₂ 加 b₂：输出 */
  readonly output: number[];
}

const addBias = (row: Vector, bias: Vector) => row.map((v, j) => v + (bias[j] ?? Number.NaN));

/** 一个词的前馈计算。useRelu 为 false 时跳过 ReLU，用来演示“两层线性变换会合并成一层”。 */
export function feedForwardSteps(
  x: Vector,
  params: FeedForwardParams,
  useRelu = true,
): FeedForwardSteps {
  const hidden = addBias(matmul([x], params.w1)[0] ?? [], params.b1);
  const activated = useRelu ? relu(hidden) : hidden;
  const output = addBias(matmul([activated], params.w2)[0] ?? [], params.b2);
  return { hidden, activated, output };
}

/** 整句话：每一行各自过一遍前馈网络，行与行之间互不影响。 */
export function feedForward(x: Matrix, params: FeedForwardParams, useRelu = true): number[][] {
  return x.map((row) => feedForwardSteps(row, params, useRelu).output);
}
