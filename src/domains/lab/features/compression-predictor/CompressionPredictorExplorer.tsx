import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  caseByKey,
  CONTEXT_CASES,
  DEMO_VOCAB_SIZE,
  evaluateCaseTier,
  isPredictorTier,
  PREDICTOR_TIERS,
  type PredictorTier,
} from './functions/compression-predictor';
import './CompressionPredictorExplorer.css';

/** 5.1 预测即压缩实验：比较三档预测器在四类任务上的概率分布、交叉熵（nats）与压缩比特（bits）。 */
export function CompressionPredictorExplorer() {
  const [caseKey, setCaseKey] = useState<string>(CONTEXT_CASES[0].key);
  const [tier, setTier] = useState<PredictorTier>('context');

  const activeCase = caseByKey(caseKey);
  const evalRes = evaluateCaseTier(activeCase, tier);
  const savedPct = Math.max(0, (1 - evalRes.bits / Math.log2(DEMO_VOCAB_SIZE)) * 100);

  return (
    <div className="lab-cpred">
      <div className="lab-cpred__controls">
        <ToggleGroup
          aria-label="选择测试语境"
          options={CONTEXT_CASES.map((c) => ({ key: c.key, label: c.label }))}
          value={activeCase.key}
          onChange={setCaseKey}
        />
        <ToggleGroup
          aria-label="切换预测器能力档位"
          options={PREDICTOR_TIERS}
          value={tier}
          onChange={(key) => {
            if (isPredictorTier(key)) setTier(key);
          }}
        />
      </div>

      <div className="lab-cpred__prompt">
        <span className="lab-cpred__tag">{activeCase.skill}</span>
        <p className="lab-cpred__sentence">
          {activeCase.prefix} <span className="lab-cpred__blank">{activeCase.target}</span>
        </p>
      </div>

      <div className="lab-cpred__metrics" aria-live="polite">
        <div className="lab-cpred__metric">
          <span className="lab-cpred__metric-label">给正确答案的概率 p</span>
          <b className="lab-cpred__metric-val">
            {evalRes.entry.targetProb < 0.001
              ? `${(evalRes.entry.targetProb * 100).toFixed(4)}%`
              : formatPercent(evalRes.entry.targetProb, 1)}
          </b>
        </div>
        <div className="lab-cpred__metric">
          <span className="lab-cpred__metric-label">交叉熵损失 −ln p</span>
          <b className="lab-cpred__metric-val">{formatNumber(evalRes.nats, 2)} nats</b>
        </div>
        <div className="lab-cpred__metric">
          <span className="lab-cpred__metric-label">压缩所需信息 −log₂ p</span>
          <b className="lab-cpred__metric-val">{formatNumber(evalRes.bits, 2)} 比特</b>
        </div>
        <div className="lab-cpred__metric">
          <span className="lab-cpred__metric-label">相对均匀编码省去</span>
          <b className="lab-cpred__metric-val">{formatNumber(savedPct, 1)}%</b>
        </div>
      </div>

      <div className="lab-cpred__bars">
        <ValueBars
          aria-label="当前预测器给候选词分配的概率"
          rowHeight={30}
          bars={evalRes.entry.topCandidates.map((cand) => ({
            key: cand.token,
            label: cand.token,
            ratio: Math.max(0.01, cand.prob),
            valueText:
              cand.prob < 0.001 ? `${(cand.prob * 100).toFixed(4)}%` : formatPercent(cand.prob, 1),
          }))}
        />
        {tier !== 'uniform' && (
          <p className="lab-cpred__bars-note">
            注：仅列出前列候选词，其余概率分散在词表其余 3 万余个词元中，故上列之和小于 100%。
          </p>
        )}
      </div>

      <p className="lab-cpred__readout" aria-live="polite">
        {evalRes.entry.note} 汇总这四类场景，当前档位平均每个位置消耗{' '}
        <b>{formatNumber(evalRes.fourCaseSummary.avgBitsPerToken, 2)} 比特</b>（等效困惑度约{' '}
        <b>{formatNumber(evalRes.fourCaseSummary.perplexity, 1)}</b>
        ），相对 32,768 词表均匀编码（15.0 比特）压缩至原体积的{' '}
        <b>{formatPercent(evalRes.fourCaseSummary.compressionRatio, 1)}</b>。
      </p>
    </div>
  );
}
