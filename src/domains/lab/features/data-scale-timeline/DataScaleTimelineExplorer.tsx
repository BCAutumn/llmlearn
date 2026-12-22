import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { CORPUS_COMPOSITIONS, type CorpusCompositionKey } from '../../shared/data/corpus-specs';
import {
  buildGroupedScaleBars,
  compositionFor,
  describeScaleMode,
  isCompositionKey,
  isScaleMode,
  isTimelineTab,
  SCALE_MODES,
  TIMELINE_TABS,
  type ScaleMode,
  type TimelineTab,
} from './functions/data-scale-timeline';
import './DataScaleTimelineExplorer.css';

/** 预训练语料规模演变（区分模型训练消费量与开源语料库存）与来源构成拆解。 */
export function DataScaleTimelineExplorer() {
  const [tab, setTab] = useState<TimelineTab>('scale');
  const [scaleMode, setScaleMode] = useState<ScaleMode>('linear');
  const [compKey, setCompKey] = useState<CorpusCompositionKey>('dolma');

  const comp = compositionFor(compKey);
  const grouped = buildGroupedScaleBars(scaleMode);

  return (
    <div className="lab-dst">
      <div className="lab-dst__controls">
        <ToggleGroup
          aria-label="选择查看视图"
          options={TIMELINE_TABS}
          value={tab}
          onChange={(key) => {
            if (isTimelineTab(key)) setTab(key);
          }}
        />
        {tab === 'scale' ? (
          <ToggleGroup
            aria-label="选择坐标标尺"
            options={SCALE_MODES}
            value={scaleMode}
            onChange={(key) => {
              if (isScaleMode(key)) setScaleMode(key);
            }}
          />
        ) : (
          <ToggleGroup
            aria-label="选择一份真实语料"
            options={CORPUS_COMPOSITIONS.map((c) => ({ key: c.key, label: c.label }))}
            value={comp.key}
            onChange={(key) => {
              if (isCompositionKey(key)) setCompKey(key);
            }}
          />
        )}
      </div>

      {tab === 'scale' ? (
        <>
          <p className="lab-dst__meta">
            <b>模型训练消费量</b>（训练全程喂给模型的总词元数，可含多轮重复）
          </p>
          <div className="lab-dst__bars">
            <ValueBars
              aria-label="2020 至 2024 年代表性大模型的训练消费词元量"
              rowHeight={32}
              bars={grouped.trainingBars}
            />
          </div>
          <p className="lab-dst__meta">
            <b>开源语料库库存与存量估算</b>（可供清洗与抽取的文本池规模）
          </p>
          <div className="lab-dst__bars">
            <ValueBars
              aria-label="代表性开源语料库库存规模与公开人类文本存量估算"
              rowHeight={32}
              bars={grouped.datasetBars}
            />
          </div>
          <p className="lab-dst__readout" aria-live="polite">
            {describeScaleMode(scaleMode)}
          </p>
        </>
      ) : (
        <>
          <p className="lab-dst__meta">
            总量 <b>{comp.totalText}</b> · 口径：{comp.basis}
          </p>
          <div className="lab-dst__bars">
            <ValueBars
              aria-label={`${comp.label} 各数据来源占比`}
              rowHeight={32}
              bars={comp.slices.map((s) => ({
                key: s.key,
                label: s.label,
                ratio: s.share,
                valueText: s.detail,
              }))}
            />
          </div>
          <p className="lab-dst__readout" aria-live="polite">
            {comp.sourceNote}
          </p>
        </>
      )}
    </div>
  );
}
