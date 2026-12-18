/**
 * 3.3 节第二张图：查询和键方向相同时，相隔越远分数怎样变。
 * 设定取自 Xiong 等（2023）画衰减曲线的做法：每个头 128 维（64 根指针），查询和键都是全 1 向量。
 * 两个底数：10000 是 RoFormer 和 LLaMA 用的，500000 是 Xiong 等人调大后的值，Llama 3 也用它。
 */
import type { Point } from '../../../../../design-system/viz/geometry';
import { formatNumber, formatPercent } from '../../../../../design-system/viz/format';
import {
  alignedScoreRatio,
  normalizeAngle,
  relativeAngles,
  rotarySpeeds,
} from '../../../shared/math/rotary';

export const HEAD_DIM = 128;
export const POINTERS = HEAD_DIM / 2;

export const BASES = [10000, 500000] as const;
export type Base = (typeof BASES)[number];
export const isBase = (value: number): value is Base => BASES.some((b) => b === value);

/** 滑块上的距离：大致按 1、2、5 的倍数往上走，配合对数横轴。 */
export const DISTANCES = [
  1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 30000,
] as const;

/** 横轴画到 10^4.5 ≈ 31623 步，盖住滑块上最远的 30000。 */
export const LOG_MAX = 4.5;

const SPEEDS: Readonly<Record<Base, readonly number[]>> = {
  10000: rotarySpeeds(HEAD_DIM, 10000),
  500000: rotarySpeeds(HEAD_DIM, 500000),
};

export function speeds(base: Base): readonly number[] {
  return SPEEDS[base];
}

/** 相隔 distance 步时，每根指针（每对维度）上查询比键多转的角度，化到一圈之内，画表盘用。 */
export function dialAngles(distance: number, base: Base): number[] {
  return relativeAngles(distance, SPEEDS[base]).map(normalizeAngle);
}

/** 每对维度对分数的贡献，以相隔 0 步时为 1。 */
export function contributions(distance: number, base: Base): number[] {
  return relativeAngles(distance, SPEEDS[base]).map(Math.cos);
}

/** 分数是相隔 0 步时的几倍。 */
export function scoreRatio(distance: number, base: Base): number {
  return alignedScoreRatio(distance, SPEEDS[base]);
}

/** 已经转满一圈的指针有几根。转速从第 0 根往后越来越慢，所以它们正好是前面这几根。 */
export function fullTurns(distance: number, base: Base): number {
  return SPEEDS[base].filter((theta) => distance * theta >= 2 * Math.PI).length;
}

/**
 * 衰减曲线：横坐标是 log₁₀(距离)，从相隔 1 步画到 10^LOG_MAX 步。
 * 距离只取整数，对数刻度上均匀取点后去掉重复的整数。
 */
export function decayCurve(base: Base): Point[] {
  const seen = new Set<number>();
  const points: Point[] = [];
  const last = Math.floor(10 ** LOG_MAX);
  for (let t = 0; t <= LOG_MAX + 1e-9; t += 0.005) {
    const distance = Math.min(Math.round(10 ** t), last);
    if (seen.has(distance)) continue;
    seen.add(distance);
    points.push({ x: Math.log10(distance), y: scoreRatio(distance, base) });
  }
  return points;
}

/** 曲线名字挂在哪个距离上：两条曲线在这里隔得开，名字不会叠在一起。 */
export const LABEL_DISTANCE = 300;

/** 图下的读数。 */
export function describeDecay(distance: number, base: Base): string {
  const full = fullTurns(distance, base);
  const ratio = scoreRatio(distance, base);
  const turned =
    full === 0
      ? '还没有指针转满一圈，转得快的指针先偏离了起点'
      : `前 ${full} 根指针已经转满一圈，指向各个方向，贡献有正有负，大体抵消；后 ${POINTERS - full} 根还没转满一圈`;
  const share = ratio >= 0 ? `分数是相隔 0 步时的 ${formatPercent(ratio, 0)}` : '分数成了负数';
  return `底数 ${base}，相隔 ${distance} 步：${turned}。64 对维度的贡献平均是 ${formatNumber(ratio, 2)}，${share}。`;
}

/** 曲线名字：挂在 LABEL_DISTANCE 处，分数高的那条写在线上方，低的写在下方。 */
export function curveLabel(base: Base): {
  readonly text: string;
  readonly at: Point;
  readonly placement: 'above' | 'below';
} {
  const other: Base = base === 10000 ? 500000 : 10000;
  const y = scoreRatio(LABEL_DISTANCE, base);
  return {
    text: `底数 ${base}`,
    at: { x: Math.log10(LABEL_DISTANCE), y },
    placement: y >= scoreRatio(LABEL_DISTANCE, other) ? 'above' : 'below',
  };
}
