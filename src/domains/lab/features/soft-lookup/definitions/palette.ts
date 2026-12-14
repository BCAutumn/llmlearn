/**
 * “用颜色理解软查找”实验的初始数据。
 * 每个值 v 是一种颜色，写成 (红, 绿, 蓝) 三个 0 到 255 之间的数；加权求和就是按比例调色，
 * 读者一眼就能看出结果偏向哪个值。向量和颜色都是示意数值。
 */
import type { Point } from '../../../../../design-system/viz/geometry';

export type Rgb = readonly [number, number, number];

export interface ColorValue {
  readonly name: string;
  readonly rgb: Rgb;
}

export const INITIAL_QUERY: Point = { x: 1, y: 1 };

/** 四个键朝着四个不同的方向，初始的查询离第一个最近、离第三个最远。 */
export const INITIAL_KEYS: readonly Point[] = [
  { x: 1.5, y: 0.5 },
  { x: -0.5, y: 1.5 },
  { x: -1.5, y: -0.5 },
  { x: 0.5, y: -1.5 },
];

export const VALUES: readonly ColorValue[] = [
  { name: '红', rgb: [214, 39, 40] },
  { name: '黄', rgb: [242, 190, 30] },
  { name: '蓝', rgb: [31, 100, 200] },
  { name: '绿', rgb: [44, 160, 44] },
];

/** “分数放大”滑块的范围：放大倍数乘在分数上，作用和 2.2 节的温度互为倒数。 */
export const SCALE_MIN = 0.25;
export const SCALE_MAX = 4;
export const SCALE_STEP = 0.25;
