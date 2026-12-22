import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  computeKvCache,
  describeKvCache,
  formatContextLabel,
  formatGiB,
  isKvModel,
  KV_MODELS,
  MAX_BATCH,
  MAX_CTX_EXP,
  MIN_BATCH,
  MIN_CTX_EXP,
  type LlamaModelKey,
} from './functions/kv-cache-growth';
import './KvCacheGrowthExplorer.css';

/** KV 缓存显存计算器：对比真实 Llama 3 模型的权重显存、GQA-8 缓存与假想 MHA 缓存。 */
export function KvCacheGrowthExplorer() {
  const [modelKey, setModelKey] = useState<LlamaModelKey>('llama3-70b');
  const [ctxExp, setCtxExp] = useState(17); // 默认 128K，一眼看出 MHA 反超权重的震撼效果
  const [batchSize, setBatchSize] = useState(1);

  const model = KV_MODELS.find((m) => m.key === modelKey) ?? KV_MODELS[1];
  const res = computeKvCache(model, ctxExp, batchSize);
  const maxBar = Math.max(res.weightsGiB, res.gqaGiB, res.mhaGiB, 1);

  return (
    <div className="lab-kv">
      <div className="lab-kv__controls">
        <ToggleGroup
          aria-label="选一个 Llama 3 模型"
          options={KV_MODELS.map((m) => ({ key: m.key, label: m.label }))}
          value={modelKey}
          onChange={(key) => {
            if (isKvModel(key)) setModelKey(key);
          }}
        />
        <Slider
          label="上下文长度"
          labelWidth="5.5em"
          min={MIN_CTX_EXP}
          max={MAX_CTX_EXP}
          step={1}
          value={ctxExp}
          valueText={`${formatContextLabel(ctxExp)} 词元`}
          onChange={setCtxExp}
        />
        <Slider
          label="并发对话数"
          labelWidth="5.5em"
          min={MIN_BATCH}
          max={MAX_BATCH}
          step={1}
          value={batchSize}
          valueText={`${batchSize} 条`}
          onChange={setBatchSize}
        />
      </div>

      <p className="lab-kv__formula">
        每词元 GQA-8 缓存 = 2 × {model.layers} 层 × {model.kvHeads} 组 KV × {model.headDim} 维 × 2
        字节 = {(res.gqaKiBPerToken * 1024).toLocaleString('en-US')} 字节（
        <b>{formatNumber(res.gqaKiBPerToken, 0)} KiB</b>；若用 MHA 的 {model.queryHeads} 组则为{' '}
        <b>{formatNumber(res.mhaKiBPerToken, 0)} KiB</b>）
      </p>

      <div className="lab-kv__bars">
        <ValueBars
          aria-label="模型权重与 KV 缓存显存对比"
          rowHeight={34}
          bars={[
            {
              key: 'weights',
              label: '模型权重（BF16）',
              ratio: res.weightsGiB / maxBar,
              valueText: formatGiB(res.weightsGiB),
            },
            {
              key: 'gqa',
              label: 'GQA-8 缓存',
              ratio: res.gqaGiB / maxBar,
              valueText: formatGiB(res.gqaGiB),
            },
            {
              key: 'mha',
              label: '若用 MHA 缓存',
              ratio: res.mhaGiB / maxBar,
              valueText: formatGiB(res.mhaGiB),
            },
          ]}
        />
      </div>

      <p className="lab-kv__readout" aria-live="polite">
        {describeKvCache(model, ctxExp, batchSize, res)}
      </p>
    </div>
  );
}
