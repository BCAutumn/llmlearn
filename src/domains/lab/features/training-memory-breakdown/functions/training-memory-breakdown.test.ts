import { describe, expect, it } from 'vitest';
import { analyzeTrainingMemory, modelForMemory } from './training-memory-breakdown';

describe('training-memory-breakdown 训练显存墙核算', () => {
  it('Llama 3 8B 仅存 BF16 权重约 15 GiB，但混合精度 AdamW 训练静态状态即达 ~120 GiB 撑爆 80 GiB 单卡', () => {
    const m8b = modelForMemory('llama3-8b');
    const res = analyzeTrainingMemory(m8b, 1, 4096, 'none');
    expect(res.mem.weightsGiB).toBeLessThan(16);
    expect(res.mem.staticStateGiB).toBeGreaterThan(115);
    expect(res.fitsSingleH100).toBe(false);
  });

  it('Llama 3.2 1B 在开启全层激活检查点后可装入单张 80 GiB H100', () => {
    const m1b = modelForMemory('llama32-1b');
    const noCkpt = analyzeTrainingMemory(m1b, 4, 4096, 'none');
    const fullCkpt = analyzeTrainingMemory(m1b, 4, 4096, 'full');
    expect(fullCkpt.mem.activationsGiB).toBeLessThan(noCkpt.mem.activationsGiB / 10);
    expect(fullCkpt.fitsSingleH100).toBe(true);
  });
});
