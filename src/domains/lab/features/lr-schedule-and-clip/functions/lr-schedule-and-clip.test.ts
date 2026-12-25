import { describe, expect, it } from 'vitest';
import {
  buildOriginalWsdBranch,
  buildSchedulePlot,
  evaluateClip,
  GRADIENT_PRESETS,
} from './lr-schedule-and-clip';

describe('lr-schedule-and-clip 逻辑', () => {
  it('追加续训至 150% 时，WSD 在 100% 处仍保持峰值学习率而余弦已跌至谷底', () => {
    const pts = buildSchedulePlot(1.5, 20);
    const atOne = pts.find((p) => Math.abs(p.progress - 1.0) < 0.02);
    expect(atOne).toBeDefined();
    expect(atOne?.wsd).toBeCloseTo(1.0, 2);
    expect(atOne?.cosine).toBeCloseTo(0.1, 1);

    // 原 100% 存盘分叉独立从 80% 处分出并降回 0，不改写主干历史
    const orig = buildOriginalWsdBranch(20);
    expect(orig[0]?.progress).toBeCloseTo(0.8, 5);
    expect(orig[orig.length - 1]?.progress).toBeCloseTo(1.0, 5);
    expect(orig[orig.length - 1]?.lr).toBeCloseTo(0.0, 5);
  });

  it('偏斜尖峰 [1, 4] 逐分量截断偏转超 30°，全局范数裁剪方向零偏转', () => {
    const skewed = GRADIENT_PRESETS[1];
    const res = evaluateClip(skewed.gx, skewed.gy, skewed.threshold);
    expect(res.triggered).toBe(true);
    expect(res.globalNorm).toBeCloseTo(1.0, 5);
    expect(res.elementAngleErrorDeg).toBeGreaterThan(30);
  });
});
