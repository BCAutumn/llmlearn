/**
 * 层归一化实验用的三个 6 维向量，手工设定的示意数值：
 * 一个正负都有，一个有个特别大的分量，一个所有分量都偏正。
 */
export const VECTORS = [
  { key: 'mixed', label: '正负都有', values: [0.8, -1.2, 2.1, 0.3, -0.5, 1.6] },
  { key: 'spike', label: '有一个特别大', values: [0.2, -0.4, 0.1, 6, 0.3, -0.2] },
  { key: 'shifted', label: '全都偏正', values: [5.2, 4.8, 6.1, 5.5, 4.2, 5.9] },
] as const;

export type VectorKey = (typeof VECTORS)[number]['key'];
