import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import {
  describeFilterSummary,
  evaluateDoc,
  FILTER_STRATEGIES,
  isFilterStrategy,
  SAMPLE_WEB_DOCS,
  summarizeDecisions,
  type FilterStrategy,
} from './functions/quality-filter-playground';
import './QualityFilterPlaygroundExplorer.css';

/** 质量过滤试验台：对比 C4 规则、Gopher 规则与教育分类器在 10 条样本上的精确率、召回率与重叠权衡。 */
export function QualityFilterPlaygroundExplorer() {
  const [strategy, setStrategy] = useState<FilterStrategy>('c4');
  const [eduThreshold, setEduThreshold] = useState(3.0);

  const summary = summarizeDecisions(strategy, eduThreshold);

  return (
    <div className="lab-qfp">
      <div className="lab-qfp__controls">
        <ToggleGroup
          aria-label="选择质量过滤方式"
          options={FILTER_STRATEGIES}
          value={strategy}
          onChange={(key) => {
            if (isFilterStrategy(key)) setStrategy(key);
          }}
        />
        {strategy === 'edu' && (
          <Slider
            label="教育分门槛"
            labelWidth="5.8em"
            min={1.0}
            max={4.5}
            step={0.5}
            value={eduThreshold}
            valueText={`≥ ${formatNumber(eduThreshold, 1)} 分`}
            onChange={setEduThreshold}
          />
        )}
      </div>

      <ul className="lab-qfp__grid" aria-label="10 条示意网页的筛选结果">
        {SAMPLE_WEB_DOCS.map((doc) => {
          const decision = evaluateDoc(doc, strategy, eduThreshold);
          const isMistake =
            (doc.kind === 'valuable' && !decision.kept) || (doc.kind === 'noise' && decision.kept);
          return (
            <li
              key={doc.key}
              className={`lab-qfp__card${decision.kept ? '' : ' lab-qfp__card--dropped'}`}
            >
              <div className="lab-qfp__head">
                <span className="lab-qfp__title">{doc.title}</span>
                <span
                  className={`lab-qfp__status${decision.kept ? ' lab-qfp__status--kept' : ''}${isMistake ? ' lab-qfp__status--warn' : ''}`}
                >
                  {decision.kept ? '保留' : '淘汰'}
                  {isMistake ? (decision.kept ? ' · 漏网' : ' · 误杀') : ''}
                </span>
              </div>
              <p className="lab-qfp__excerpt">{doc.excerpt}</p>
              <p className="lab-qfp__reason">{decision.reason}</p>
            </li>
          );
        })}
      </ul>

      <p className="lab-qfp__readout" aria-live="polite">
        当前保留{' '}
        <b>
          {summary.keptTotal} / {SAMPLE_WEB_DOCS.length}
        </b>{' '}
        篇（好样本留住{' '}
        <b>
          {summary.keptValuable} / {summary.totalValuable}
        </b>
        ，误杀 <b>{summary.falseDrops}</b> 篇，漏进噪声/错误页 <b>{summary.leakedNoise}</b> 篇）。{' '}
        {describeFilterSummary(strategy, eduThreshold, summary)}
      </p>
    </div>
  );
}
