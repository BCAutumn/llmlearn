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
          (eduThreshold <= 1.0
            ? ' 门槛放得过低（≤ 1.0 分）：虽然 4 篇好样本全部留住，但语法工整的 SEO 营销水文（1.1 分）与截断摘要（1.2 分）已经混进训练集。'
            : eduThreshold < 3.0
              ? ' 当前门槛（1.5–2.5 分）在这一小组样本上刚好挡下全部 4 篇噪声，同时保住了全部 4 篇好样本（含非教材类的现代诗）。'
              : eduThreshold < 4.0
                ? ' 门槛升到 3.0–3.5 分后，噪声全被挡在门外，科普文章、编程教程与科普问答均保留；但现代诗（2.6 分）因不像教材已被淘汰——筛选越偏向教科书，语料多样性就越窄。'
                : ' 门槛提得过于严苛（≥ 4.0 分）：不仅现代诗被淘汰，连科普问答（3.9 分）甚至编程教程（4.2 分）等高价值内容也被大批误杀，可用词元量急剧萎缩。')}
      </p>
    </div>
  );
}
