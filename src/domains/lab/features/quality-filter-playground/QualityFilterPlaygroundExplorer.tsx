import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import {
  evaluateDoc,
  FILTER_STRATEGIES,
  isFilterStrategy,
  SAMPLE_WEB_DOCS,
  summarizeDecisions,
  type FilterStrategy,
} from './functions/quality-filter-playground';
import './QualityFilterPlaygroundExplorer.css';

/** 质量过滤试验台：对比 C4 规则、Gopher 规则与教育分类器在 8 条样本上的保留、误杀与漏网情况。 */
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

      <ul className="lab-qfp__grid" aria-label="8 条示意网页的筛选结果">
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
        ，误杀 <b>{summary.falseDrops}</b> 篇，漏进噪声 <b>{summary.leakedNoise}</b> 篇）。
        {strategy === 'c4' &&
          ' C4 的硬规则一刀切掉了带花括号的编程教程和无行尾标点的诗歌，却放过了语法工整的 SEO 营销水文。'}
        {strategy === 'gopher' &&
          ' Gopher 改用统计比例，保住了代码与诗歌，也能拦住清单和截断页，但同样看不穿语法正常的 SEO 水文。'}
        {strategy === 'edu' &&
          (eduThreshold >= 3.0
            ? ' 教育分类器看懂了内容密度，成功挡下 SEO 水文并留下科普与编程教程；不过门槛调到 ≥ 3.0 后，现代诗这类非教材文本也被筛掉——筛选越像教科书，语料多样性就越窄。'
            : ' 门槛放宽到 3.0 以下后，现代诗回来了，但阈值继续下调到 1.0 时，SEO 水文与截断摘要也会重新混进来。')}
      </p>
    </div>
  );
}
