import { formatNumber } from '../../../../../design-system/viz/format';
import type { Point } from '../../../../../design-system/viz/geometry';
import { sigmoid, swish } from '../../../shared/math/swiglu';

export const Z_MIN = -4;
export const Z_MAX = 4;

/** 采样 Swish 与 ReLU 两条曲线用于绘制。 */
export function activationCurves(samples = 81): {
  readonly swishPoints: Point[];
  readonly reluPoints: Point[];
} {
  const swishPoints: Point[] = [];
  const reluPoints: Point[] = [];
  for (let i = 0; i < samples; i++) {
    const z = Z_MIN + ((Z_MAX - Z_MIN) * i) / (samples - 1);
    swishPoints.push({ x: z, y: swish(z) });
    reluPoints.push({ x: z, y: Math.max(0, z) });
  }
  return { swishPoints, reluPoints };
}

export interface GateSample {
  readonly gateInput: number;
  readonly valueInput: number;
  readonly sigmoidVal: number;
  readonly swishVal: number;
  readonly reluVal: number;
  readonly gatedOutput: number;
}

export function evaluateGate(gateInput: number, valueInput: number): GateSample {
  const sigmoidVal = sigmoid(gateInput);
  const swishVal = swish(gateInput);
  const reluVal = Math.max(0, gateInput);
  return {
    gateInput,
    valueInput,
    sigmoidVal,
    swishVal,
    reluVal,
    gatedOutput: swishVal * valueInput,
  };
}

export interface FfnBudgetRow {
  readonly key: string;
  readonly label: string;
  /** 占 d_model² 的倍数 */
  readonly coeff: number;
  readonly detail: string;
}

/** 以 d_model² 为单位比较三种前馈层配置的参数量。 */
export const FFN_BUDGET_ROWS: readonly FfnBudgetRow[] = [
  {
    key: 'relu-4d',
    label: 'ReLU 4d（2 矩阵）',
    coeff: 8,
    detail: '8d²',
  },
  {
    key: 'swiglu-4d',
    label: 'SwiGLU 4d（3 矩阵）',
    coeff: 12,
    detail: '12d²',
  },
  {
    key: 'swiglu-83d',
    label: 'SwiGLU 8/3 d（3 矩阵）',
    coeff: 8,
    detail: '8d²',
  },
] as const;

export function describeGate(sample: GateSample): string {
  const z = formatNumber(sample.gateInput, 2);
  const s = formatNumber(sample.swishVal, 2);
  const v = formatNumber(sample.valueInput, 2);
  const out = formatNumber(sample.gatedOutput, 2);
  if (sample.gateInput < -2.2) {
    return `门控输入 x·w = ${z} 很负：Swish(${z}) = ${s} 接近 0，把数值支路 x·v = ${v} 几乎完全关掉，乘积只有 ${out}。`;
  }
  if (sample.gateInput < 0) {
    return `门控输入 x·w = ${z} 在零点左侧：ReLU 直接截成 0，Swish(${z}) = ${s} 则平滑地留出一点微小负值，和数值支路 ${v} 相乘得 ${out}。`;
  }
  return `门控输入 x·w = ${z} 为正：门打开到 Swish(${z}) = ${s}，按这个比例放行数值支路 x·v = ${v}，得到 ${out}。两个输入相乘，让一个单元能同时看两组特征。`;
}
