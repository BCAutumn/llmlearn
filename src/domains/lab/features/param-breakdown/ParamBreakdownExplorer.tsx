import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { REAL_MODELS, weightsGiB } from '../../shared/model-specs/dense-models';
import {
  breakdownFor,
  describeModelBreakdown,
  formatGiBCompact,
  formatParamsZh,
  isRealModelKey,
} from './functions/param-breakdown';
import './ParamBreakdownExplorer.css';

/** 真实大模型参数账单：切换 1B 到 405B 与 GPT-3，看四块参数占比怎样演变。 */
export function ParamBreakdownExplorer() {
  const [modelKey, setModelKey] = useState('llama3-8b');
  const { spec, parts } = breakdownFor(modelKey);

  const ffnRatio = parts.ffn / parts.total;
  const attnRatio = parts.attention / parts.total;
  const embRatio = parts.embedding / parts.total;
  const normRatio = parts.normAndBias / parts.total;

  return (
    <div className="lab-pbd">
      <ToggleGroup
        aria-label="选一个真实模型"
        options={REAL_MODELS.map((m) => ({ key: m.key, label: m.label }))}
        value={spec.key}
        onChange={(key) => {
          if (isRealModelKey(key)) setModelKey(key);
        }}
      />

      <dl className="lab-pbd__specs">
        <div>
          <dt>层数 L</dt>
          <dd>{spec.layers}</dd>
        </div>
        <div>
          <dt>宽度 d</dt>
          <dd>{spec.dModel.toLocaleString('en-US')}</dd>
        </div>
        <div>
          <dt>前馈宽度</dt>
          <dd>
            {spec.dFf.toLocaleString('en-US')}（{spec.ffnMatrices} 矩阵）
          </dd>
        </div>
        <div>
          <dt>头数 Q / KV</dt>
          <dd>
            {spec.queryHeads} / {spec.kvHeads}
          </dd>
        </div>
        <div>
          <dt>词表与输出</dt>
          <dd>
            {spec.vocabSize.toLocaleString('en-US')}（{spec.tiedEmbeddings ? '共享' : '独立'}）
          </dd>
        </div>
        <div>
          <dt>总计 / BF16</dt>
          <dd>
            {formatParamsZh(parts.total)} · {formatGiBCompact(weightsGiB(parts.total, 2))}
          </dd>
        </div>
      </dl>

      <div className="lab-pbd__bars">
        <ValueBars
          aria-label={`${spec.label} 各部分参数占比`}
          rowHeight={34}
          bars={[
            {
              key: 'ffn',
              label: '前馈网络',
              ratio: ffnRatio,
              valueText: `${formatParamsZh(parts.ffn)} · ${formatPercent(ffnRatio, 1)}`,
            },
            {
              key: 'attn',
              label: '注意力',
              ratio: attnRatio,
              valueText: `${formatParamsZh(parts.attention)} · ${formatPercent(attnRatio, 1)}`,
            },
            {
              key: 'embed',
              label: spec.learnedPosMaxLen > 0 ? '词表与位置' : '词表矩阵',
              ratio: embRatio,
              valueText: `${formatParamsZh(parts.embedding)} · ${formatPercent(embRatio, 1)}`,
            },
            {
              key: 'norm',
              label: '归一化/偏置',
              ratio: Math.max(normRatio, 0.004),
              valueText: `${formatParamsZh(parts.normAndBias)} · ${normRatio < 0.0005 ? '<0.05%' : formatPercent(normRatio, 2)}`,
            },
          ]}
        />
      </div>

      <p className="lab-pbd__readout" aria-live="polite">
        {describeModelBreakdown(spec, parts)}
      </p>
    </div>
  );
}
