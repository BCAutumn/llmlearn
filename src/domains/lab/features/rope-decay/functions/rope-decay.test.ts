import { describe, expect, it } from 'vitest';
import {
  contributions,
  curveLabel,
  decayCurve,
  describeDecay,
  dialAngles,
  DISTANCES,
  fullTurns,
  LOG_MAX,
  scoreRatio,
} from './rope-decay';

describe('方向相同的查询和键：分数随距离变小', () => {
  it('相隔 0 步时是 1，相隔 1 步时 64 根指针各转 θ_i，贡献都还接近 1', () => {
    expect(scoreRatio(0, 10000)).toBe(1);
    expect(dialAngles(0, 10000).every((a) => a === 0)).toBe(true);
    expect(contributions(1, 10000)[0]).toBeCloseTo(Math.cos(1), 12);
  });

  it('底数 10000：相隔 10、100、1000、2048 步时约是 0.67、0.48、0.16、0.12', () => {
    expect(scoreRatio(10, 10000).toFixed(2)).toBe('0.67');
    expect(scoreRatio(100, 10000).toFixed(2)).toBe('0.48');
    expect(scoreRatio(1000, 10000).toFixed(2)).toBe('0.16');
    expect(scoreRatio(2048, 10000).toFixed(2)).toBe('0.12');
  });

  it('底数 500000 衰减得慢：同样的距离上分数都更高', () => {
    for (const d of [10, 100, 1000, 2048, 4096, 16384]) {
      expect(scoreRatio(d, 500000)).toBeGreaterThan(scoreRatio(d, 10000));
    }
    expect(scoreRatio(1000, 500000).toFixed(2)).toBe('0.49');
  });

  it('不是一路单调往下：远处会上下摆动', () => {
    expect(scoreRatio(4096, 10000)).toBeLessThan(0);
    expect(scoreRatio(8192, 10000)).toBeGreaterThan(scoreRatio(4096, 10000));
  });

  it('转满一圈的指针：底数 10000、相隔 100 步时是前 20 根', () => {
    expect(fullTurns(100, 10000)).toBe(20);
    expect(fullTurns(100, 500000)).toBeLessThan(20);
    expect(fullTurns(1, 10000)).toBe(0);
  });
});

describe('画图', () => {
  it('曲线横坐标从 0 到 LOG_MAX，距离不重复，纵坐标落在 −0.5 到 1 之间', () => {
    for (const base of [10000, 500000] as const) {
      const points = decayCurve(base);
      expect(points[0]?.x).toBe(0);
      expect(points.at(-1)?.x ?? 0).toBeLessThanOrEqual(LOG_MAX);
      expect(new Set(points.map((p) => p.x)).size).toBe(points.length);
      points.forEach((p) => {
        expect(p.y).toBeGreaterThan(-0.5);
        expect(p.y).toBeLessThanOrEqual(1);
      });
    }
  });

  it('滑块上的距离都在横轴范围内', () => {
    DISTANCES.forEach((d) => expect(Math.log10(d)).toBeLessThanOrEqual(LOG_MAX));
  });

  it('两条曲线的名字一上一下，隔得开', () => {
    const a = curveLabel(10000);
    const b = curveLabel(500000);
    expect(a.placement).toBe('below');
    expect(b.placement).toBe('above');
    expect(b.at.y - a.at.y).toBeGreaterThan(0.15);
  });
});

describe('读数', () => {
  it('说出转满一圈的有几根、贡献的平均值', () => {
    expect(describeDecay(100, 10000)).toBe(
      '底数 10000，相隔 100 步：前 20 根指针已经转满一圈，指向各个方向，贡献有正有负，大体抵消；后 44 根还没转满一圈。64 对维度的贡献平均是 0.48，分数是相隔 0 步时的 48%。',
    );
    expect(describeDecay(2, 10000)).toContain('还没有指针转满一圈');
    expect(describeDecay(20000, 10000)).toMatch(/分数成了负数|分数是相隔 0 步时的/);
  });
});
