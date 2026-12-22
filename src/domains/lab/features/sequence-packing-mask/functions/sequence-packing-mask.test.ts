import { describe, expect, it } from 'vitest';
import {
  canAttendInPacking,
  effectiveUtilization,
  lossTargetForSlot,
} from './sequence-packing-mask';

describe('sequence-packing-mask 打包与文档隔离掩码', () => {
  it('拼接+文档隔离模式下利用率 100%，且文档 B 的“今天”看不见文档 A 的“苹果”', () => {
    expect(effectiveUtilization('packed-isolated')).toBe(1);
    // index 4 是文档 B 的“今天”，index 2 是文档 A 的“苹果”
    expect(canAttendInPacking('packed-isolated', 4, 2)).toBe(false);
    expect(canAttendInPacking('packed-isolated', 4, 4)).toBe(true);
    expect(canAttendInPacking('packed-isolated', 5, 4)).toBe(true);
    expect(canAttendInPacking('packed-isolated', 5, 3)).toBe(false);
    expect(lossTargetForSlot('packed-isolated', 3).computesLoss).toBe(false);
  });

  it('直接拼接+普通因果掩码会让文档 B 看见文档 A', () => {
    expect(effectiveUtilization('packed-naive')).toBe(1);
    expect(canAttendInPacking('packed-naive', 4, 2)).toBe(true);
    expect(canAttendInPacking('packed-naive', 4, 3)).toBe(true);
    expect(lossTargetForSlot('packed-naive', 3).computesLoss).toBe(true);
  });

  it('单独补齐模式下 4 个空位浪费了一半窗口，且 <pad> 不参与注意力与损失', () => {
    expect(effectiveUtilization('padded')).toBe(0.5);
    expect(canAttendInPacking('padded', 4, 0)).toBe(false);
    expect(lossTargetForSlot('padded', 3).computesLoss).toBe(false);
    expect(lossTargetForSlot('padded', 4).computesLoss).toBe(false);
  });
});
