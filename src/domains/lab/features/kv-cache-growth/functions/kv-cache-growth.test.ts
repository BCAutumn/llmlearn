import { describe, expect, it } from 'vitest';
import { computeKvCache, describeKvCache, KV_MODELS } from './kv-cache-growth';

describe('KV 缓存显存计算', () => {
  it('精确复现 Llama 3 8B / 70B / 405B 在 128K 单条对话下的 GQA 与 MHA 缓存', () => {
    const [m8, m70, m405] = KV_MODELS;

    const r8 = computeKvCache(m8, 17, 1); // 2^17 = 131072 (128K)
    expect(r8.gqaKiBPerToken).toBe(128);
    expect(r8.gqaGiB).toBe(16);
    expect(r8.mhaGiB).toBe(64);
    expect(r8.compressionFactor).toBe(4);

    const r70 = computeKvCache(m70, 17, 1);
    expect(r70.gqaKiBPerToken).toBe(320);
    expect(r70.gqaGiB).toBe(40);
    expect(r70.mhaGiB).toBe(320);
    expect(r70.compressionFactor).toBe(8);

    const r405 = computeKvCache(m405, 17, 1);
    expect(r405.gqaKiBPerToken).toBe(504);
    expect(r405.gqaGiB).toBe(63);
    expect(r405.mhaGiB).toBe(1008);
    expect(r405.compressionFactor).toBe(16);
  });

  it('并发数加倍时 KV 缓存精确加倍，权重不变', () => {
    const m70 = KV_MODELS[1];
    const b1 = computeKvCache(m70, 15, 1);
    const b8 = computeKvCache(m70, 15, 8);
    expect(b8.weightsGiB).toBe(b1.weightsGiB);
    expect(b8.gqaGiB).toBeCloseTo(b1.gqaGiB * 8, 10);
    expect(describeKvCache(m70, 17, 1, computeKvCache(m70, 17, 1))).toContain('反超模型权重');
  });
});
