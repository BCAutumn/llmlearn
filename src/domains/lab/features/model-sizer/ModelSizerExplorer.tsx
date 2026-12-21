import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  ARCH_STYLES,
  describeEstimate,
  estimateModelSize,
  formatMem,
  formatParamsShort,
  isArchStyle,
  isPrecision,
  MAX_LAYERS,
  MIN_LAYERS,
  PRECISIONS,
  TIE_OPTIONS,
  VOCAB_CHOICES,
  WIDTH_CHOICES,
  type ArchStyle,
  type PrecisionKey,
} from './functions/model-sizer';
import './ModelSizerExplorer.css';

/** 自定义模型参数与显存估算器：拖动 L、d、V，直观感受 d² 增长规律与不同存储精度的显存差异。 */
export function ModelSizerExplorer() {
  const [layers, setLayers] = useState(32);
  const [widthIdx, setWidthIdx] = useState(3); // 4096
  const [vocabIdx, setVocabIdx] = useState(4); // 128,256
  const [style, setStyle] = useState<ArchStyle>('modern');
  const [tied, setTied] = useState(false);
  const [precision, setPrecision] = useState<PrecisionKey>('bf16');

  const dModel = WIDTH_CHOICES[widthIdx] ?? 4096;
  const vocabSize = VOCAB_CHOICES[vocabIdx] ?? 128_256;
  const input = { layers, dModel, vocabSize, style, tied, precision } as const;
  const res = estimateModelSize(input);

  const ffnRatio = res.parts.ffn / res.parts.total;
  const attnRatio = res.parts.attention / res.parts.total;
  const embRatio = res.parts.embedding / res.parts.total;

  return (
    <div className="lab-sizer">
      <div className="lab-sizer__controls">
        <Slider
          label="层数 L"
          labelWidth="5.5em"
          min={MIN_LAYERS}
          max={MAX_LAYERS}
          step={4}
          value={layers}
          valueText={`${layers} 层`}
          onChange={setLayers}
        />
        <Slider
          label="向量宽度 d"
          labelWidth="5.5em"
          min={0}
          max={WIDTH_CHOICES.length - 1}
          step={1}
          value={widthIdx}
          valueText={`${dModel.toLocaleString('en-US')} 维`}
          onChange={setWidthIdx}
        />
        <Slider
          label="词表大小 V"
          labelWidth="5.5em"
          min={0}
          max={VOCAB_CHOICES.length - 1}
          step={1}
          value={vocabIdx}
          valueText={vocabSize.toLocaleString('en-US')}
          onChange={setVocabIdx}
        />
        <div className="lab-sizer__toggles">
          <ToggleGroup
            aria-label="架构风格"
            options={ARCH_STYLES}
            value={style}
            onChange={(key) => {
              if (isArchStyle(key)) setStyle(key);
            }}
          />
          <ToggleGroup
            aria-label="词表与输出投影是否共享"
            options={TIE_OPTIONS}
            value={tied ? 'tied' : 'untied'}
            onChange={(key) => setTied(key === 'tied')}
          />
          <ToggleGroup
            aria-label="权重存储精度"
            options={PRECISIONS.map((p) => ({ key: p.key, label: p.label }))}
            value={precision}
            onChange={(key) => {
              if (isPrecision(key)) setPrecision(key);
            }}
          />
        </div>
      </div>

      <div className="lab-sizer__summary">
        <div>
          <span className="lab-sizer__k">精确总参数</span>
          <strong className="lab-sizer__v">{formatParamsShort(res.parts.total)}</strong>
        </div>
        <div>
          <span className="lab-sizer__k">12Ld² 速算</span>
          <strong className="lab-sizer__v">{formatParamsShort(res.parts.approx12Ld2)}</strong>
        </div>
        <div>
          <span className="lab-sizer__k">仅存权重显存</span>
          <strong className="lab-sizer__v">{formatMem(res.memoryGiB)}</strong>
        </div>
      </div>

      <div className="lab-sizer__bars">
        <ValueBars
          aria-label="自定义模型参数构成"
          rowHeight={32}
          bars={[
            {
              key: 'ffn',
              label: '前馈网络',
              ratio: ffnRatio,
              valueText: `${formatParamsShort(res.parts.ffn)} · ${formatPercent(ffnRatio, 1)}`,
            },
            {
              key: 'attn',
              label: '注意力',
              ratio: attnRatio,
              valueText: `${formatParamsShort(res.parts.attention)} · ${formatPercent(attnRatio, 1)}`,
            },
            {
              key: 'embed',
              label: '词表矩阵',
              ratio: embRatio,
              valueText: `${formatParamsShort(res.parts.embedding)} · ${formatPercent(embRatio, 1)}`,
            },
          ]}
        />
      </div>

      <p className="lab-sizer__readout" aria-live="polite">
        {describeEstimate(input, res)}
      </p>
    </div>
  );
}
