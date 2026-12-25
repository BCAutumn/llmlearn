import { describe, expect, it } from 'vitest';
import { simulateMoeBatchFlow } from './moe-batch-flow';

describe('6.3 一批词元如何经过 MoE 层仿真逻辑', () => {
  it('8 词元 Top-2 路由精确产生 16 份槽位，四专家收词数为 [6, 5, 3, 2]', () => {
    const res = simulateMoeBatchFlow(null, false);
    expect(res.totalTokens).toBe(8);
    expect(res.totalSlots).toBe(16);
    expect(res.buckets.map((b) => b.received.length)).toEqual([6, 5, 3, 2]);
    expect(res.totalDroppedSlots).toBe(0);
    expect(res.maxBucketLoad).toBe(6);
    expect(res.minBucketLoad).toBe(2);
  });

  it('开启容量上限 = 4 时，E1 丢弃 2 份、E2 丢弃 1 份，共丢弃 3 份槽位且句号两路皆被丢弃', () => {
    const res = simulateMoeBatchFlow(4, false);
    expect(res.buckets.map((b) => b.droppedCount)).toEqual([2, 1, 0, 0]);
    expect(res.totalDroppedSlots).toBe(3);
    // 第 7 个词元“。”选 E1（第 5 位超限）和 E2（第 5 位超限），两路全被跳过走残差
    const punct = res.combineRows.find((r) => r.token === '。');
    expect(punct?.droppedBranches).toBe(2);
    expect(punct?.keptBranches).toBe(0);
  });

  it('开启两卡 EP（GPU 0 管 E1/E2，GPU 1 管 E3/E4）时精确统计跨卡 All-to-All 派发数', () => {
    const res = simulateMoeBatchFlow(null, true);
    // GPU 0 词元（1..4）去 E3/E4 的槽位：喜欢→E3、今天→E3（2 份）；
    // GPU 1 词元（5..8）去 E1/E2 的槽位：天气→E2、很好→E1、。→E1/E2、<eos>→E1（5 份）；合计 7 份跨卡
    expect(res.crossGpuDispatchCount).toBe(7);
  });
});
