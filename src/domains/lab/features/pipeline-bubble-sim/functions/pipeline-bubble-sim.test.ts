import { describe, expect, it } from 'vitest';
import { analyzePipeline } from './pipeline-bubble-sim';

describe('pipeline-bubble-sim 逻辑', () => {
  it('4 阶段 8 微批时，1F1B 与 GPipe 气泡率相同但激活峰值减半，交错 1F1B 气泡进一步压低', () => {
    const naive = analyzePipeline(4, 8, 'naive');
    const gpipe = analyzePipeline(4, 8, 'gpipe');
    const oneFOneB = analyzePipeline(4, 8, '1f1b');
    const interleaved = analyzePipeline(4, 8, 'interleaved');

    expect(naive.bubblePct).toBeCloseTo(75.0, 1);
    expect(gpipe.bubblePct).toBeCloseTo(27.3, 1);
    expect(oneFOneB.bubblePct).toBeCloseTo(27.3, 1);
    expect(gpipe.schedule.peakStoredMicroBatches).toBe(8);
    expect(oneFOneB.schedule.peakStoredMicroBatches).toBe(4);
    expect(interleaved.bubblePct).toBeCloseTo(15.8, 1);
  });
});
