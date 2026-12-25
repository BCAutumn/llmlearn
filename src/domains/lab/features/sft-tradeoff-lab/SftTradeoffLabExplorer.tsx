import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  DYNAMICS_MODE_OPTIONS,
  evaluateBusinessStrategy,
  GOAL_OPTIONS,
  isBusinessGoal,
  isDynamicsMode,
  isResourceBudget,
  isTradeoffTab,
  RESOURCE_OPTIONS,
  runDynamicsDemo,
  TRADEOFF_TABS,
  type BusinessGoal,
  type ResourceBudget,
  type TradeoffTab,
} from './functions/sft-tradeoff-lab';
import type { SftDynamicsMode } from '../../shared/math/sft';
import './SftTradeoffLabExplorer.css';

/** 7.6 拟合—遗忘—幻觉动力学模拟与业务落地选型诊断台。 */
export function SftTradeoffLabExplorer() {
  const [tab, setTab] = useState<TradeoffTab>('dynamics');
  const [mode, setMode] = useState<SftDynamicsMode>('full-ft');
  const [epochs, setEpochs] = useState<number>(2);
  const [unknownPct, setUnknownPct] = useState<number>(20);

  const [goal, setGoal] = useState<BusinessGoal>('fresh-knowledge');
  const [budget, setBudget] = useState<ResourceBudget>('single-gpu-small');

  const dyn = runDynamicsDemo(mode, epochs, unknownPct);
  const adv = evaluateBusinessStrategy(goal, budget);

  return (
    <div className="lab-stl">
      <div className="lab-stl__tabs">
        <ToggleGroup
          aria-label="切换微调副作用与选型视图"
          options={TRADEOFF_TABS}
          value={tab}
          onChange={(k) => {
            if (isTradeoffTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'dynamics' ? (
        <>
          <div className="lab-stl__controls">
            <ToggleGroup
              aria-label="选择微调方式"
              options={DYNAMICS_MODE_OPTIONS}
              value={mode}
              onChange={(k) => {
                if (isDynamicsMode(k)) setMode(k);
              }}
            />
          </div>

          <div className="lab-stl__sliders">
            <Slider
              label="训练轮次（Epochs）"
              min={1}
              max={8}
              step={1}
              value={epochs}
              valueText={`${epochs} 轮`}
              labelWidth="10.5em"
              onChange={setEpochs}
            />
            <Slider
              label="未知新事实占比"
              min={0}
              max={70}
              step={10}
              value={unknownPct}
              valueText={`${unknownPct}%`}
              labelWidth="10.5em"
              onChange={setUnknownPct}
            />
          </div>

          <div className="lab-stl__kpis" aria-live="polite">
            <div className="lab-stl__kpi">
              <span className="lab-stl__kpi-label">目标任务拟合分</span>
              <b className="lab-stl__kpi-val">{dyn.result.finalTargetSkill.toFixed(1)} 分</b>
            </div>
            <div className="lab-stl__kpi">
              <span className="lab-stl__kpi-label">通用能力保留（防遗忘）</span>
              <b className="lab-stl__kpi-val">{dyn.result.finalGeneralRetention.toFixed(1)} 分</b>
            </div>
            <div className="lab-stl__kpi">
              <span className="lab-stl__kpi-label">事实幻觉风险（推荐早停点）</span>
              <b className="lab-stl__kpi-val">
                {dyn.result.finalHallucinationRate.toFixed(1)}%（第{' '}
                {dyn.result.recommendedStopEpoch} 轮）
              </b>
            </div>
          </div>

          <div className="lab-stl__plot-card">
            <div className="lab-stl__section-title">
              随训练轮次拉锯（教学示意）：实线 = 目标任务拟合，虚线 = 通用能力保留
            </div>
            <LinePlot
              aria-label="目标任务拟合与通用能力保留随训练轮次变化曲线"
              height={185}
              marginLeft={44}
              x={{
                domain: [0, 8],
                ticks: [0, 1, 2, 3, 4, 5, 6, 7, 8],
                label: '训练轮次',
              }}
              y={{
                domain: [40, 100],
                ticks: [40, 55, 70, 85, 100],
                label: '得分',
              }}
              series={[
                {
                  key: 'target',
                  points: dyn.targetCurve,
                  variant: 'main',
                  label: {
                    text: '目标拟合',
                    at: { x: 8, y: dyn.targetCurve[8]?.y ?? 80 },
                    placement: 'above-left',
                  },
                },
                {
                  key: 'retention',
                  points: dyn.retentionCurve,
                  variant: 'reference',
                  label: {
                    text: '通用保留',
                    at: { x: 8, y: dyn.retentionCurve[8]?.y ?? 60 },
                    placement: 'below-left',
                  },
                },
              ]}
              markers={[
                {
                  key: 'curr-target',
                  point: { x: epochs, y: dyn.result.finalTargetSkill },
                  emphasis: 'strong',
                  guides: true,
                },
              ]}
            />
          </div>

          <div className="lab-stl__bars">
            <ValueBars
              aria-label="当前轮次三项指标快照"
              role="k"
              bars={[
                {
                  key: 'fit',
                  label: '目标拟合',
                  ratio: dyn.result.finalTargetSkill / 100,
                  valueText: `${dyn.result.finalTargetSkill.toFixed(1)} 分`,
                },
                {
                  key: 'ret',
                  label: '通用保留',
                  ratio: dyn.result.finalGeneralRetention / 100,
                  valueText: `${dyn.result.finalGeneralRetention.toFixed(1)} 分`,
                },
                {
                  key: 'hall',
                  label: '幻觉风险',
                  ratio: dyn.result.finalHallucinationRate / 100,
                  valueText: `${dyn.result.finalHallucinationRate.toFixed(1)}%`,
                },
              ]}
            />
          </div>

          <p className="lab-stl__readout" aria-live="polite">
            当前配置下综合早停甜点落在约 <b>第 {dyn.result.recommendedStopEpoch} 轮</b>：
            {unknownPct === 0
              ? `当前样本全部来自基座已知事实（0% 未知新事实），没有强灌新知识的风险；但继续多训仍会因窄任务过拟合导致通用能力保留下滑至 ${dyn.result.finalGeneralRetention.toFixed(1)} 分（幻觉风险仅小幅升至 ${dyn.result.finalHallucinationRate.toFixed(1)}%）。`
              : `继续往后多训几轮虽还能一点点挤高目标拟合，但当数据里混有 ${unknownPct}% 未知新事实时，强行背诵这些新事实会把幻觉风险推高到 ${dyn.result.finalHallucinationRate.toFixed(1)}%，同时拉低通用能力保留至 ${dyn.result.finalGeneralRetention.toFixed(1)} 分。`}
            可切到“低秩 LoRA”或“全参 + 通用数据回放”对比遗忘曲线斜率。
          </p>
        </>
      ) : (
        <>
          <div className="lab-stl__controls">
            <ToggleGroup
              aria-label="选择核心业务目标"
              options={GOAL_OPTIONS}
              value={goal}
              onChange={(k) => {
                if (isBusinessGoal(k)) setGoal(k);
              }}
            />
            <ToggleGroup
              aria-label="选择算力与数据条件"
              options={RESOURCE_OPTIONS}
              value={budget}
              onChange={(k) => {
                if (isResourceBudget(k)) setBudget(k);
              }}
            />
          </div>

          <div className="lab-stl__cards" aria-live="polite">
            {adv.cards.map((card) => (
              <article
                key={card.key}
                className={`lab-stl__card ${card.key === adv.winnerKey ? 'lab-stl__card--win' : ''}`}
              >
                <header className="lab-stl__card-head">
                  <strong>{card.name}</strong>
                  <span
                    className={`lab-stl__tag lab-stl__tag--${
                      card.tag === '推荐' ? 'ok' : card.tag === '折中可用' ? 'mid' : 'warn'
                    }`}
                  >
                    {card.tag} · {card.score} 分
                  </span>
                </header>
                <p className="lab-stl__card-desc">{card.rationale}</p>
              </article>
            ))}
          </div>

          <p className="lab-stl__readout" aria-live="polite">
            {adv.summary}
          </p>
        </>
      )}
    </div>
  );
}
