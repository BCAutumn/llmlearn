import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import { type BalanceStrategyKey } from '../../shared/math/moe';
import {
  ALPHA_OPTIONS,
  buildCountsFromExpert0,
  evaluateCapacityScenario,
  isBalanceStrategy,
  isLoadBalanceTab,
  LOAD_BALANCE_TABS,
  LOAD_PRESETS,
  runStrategyComparison,
  STRATEGY_OPTIONS,
  type LoadBalanceTab,
} from './functions/load-balance-lab';
import './LoadBalanceLabExplorer.css';

/** 6.3 负载均衡实验室：Switch 辅助损失/容量丢词 + 多步动态偏置平衡仿真。 */
export function LoadBalanceLabExplorer() {
  const [tab, setTab] = useState<LoadBalanceTab>('capacity');
  const [presetKey, setPresetKey] = useState<string>('mild');
  const [counts, setCounts] = useState<readonly [number, number, number, number]>([40, 25, 20, 15]);
  const [alpha, setAlpha] = useState<number>(0.01);
  const [cf, setCf] = useState<number>(1.25);
  const [strategy, setStrategy] = useState<BalanceStrategyKey>('none');

  const applyPreset = (key: string) => {
    const found = LOAD_PRESETS.find((p) => p.key === key);
    if (!found) return;
    setPresetKey(found.key);
    setCounts(found.counts);
  };

  const capRes = evaluateCapacityScenario(counts, alpha, cf);
  const { activeSummary, allFinal } = runStrategyComparison(strategy);
  const noneSummary = allFinal.find((s) => s.key === 'none') ?? activeSummary;
  const biasSummary = allFinal.find((s) => s.key === 'bias-free') ?? activeSummary;

  const maxBarTokens = Math.max(50, ...counts, capRes.expertCapacity);

  return (
    <div className="lab-lbl">
      <ToggleGroup
        aria-label="切换负载均衡实验视图"
        options={LOAD_BALANCE_TABS}
        value={tab}
        onChange={(k) => {
          if (isLoadBalanceTab(k)) setTab(k);
        }}
      />

      {tab === 'capacity' ? (
        <>
          <div className="lab-lbl__controls">
            <ToggleGroup
              aria-label="选择专家负载分配场景"
              options={LOAD_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
              value={presetKey}
              onChange={applyPreset}
            />
            <ToggleGroup
              aria-label="选择辅助损失系数 α"
              options={ALPHA_OPTIONS}
              value={String(alpha)}
              onChange={(k) => setAlpha(Number(k))}
            />
            <div className="lab-lbl__sliders">
              <Slider
                label="专家 1 词元数"
                labelWidth="6.5em"
                min={25}
                max={94}
                step={1}
                value={counts[0]}
                valueText={`${counts[0]} 词元`}
                onChange={(v) => {
                  setCounts(buildCountsFromExpert0(v));
                  setPresetKey('');
                }}
              />
              <Slider
                label="容量因子 CF"
                labelWidth="6.5em"
                min={1.0}
                max={2.0}
                step={0.25}
                value={cf}
                valueText={`CF = ${cf.toFixed(2)}`}
                onChange={setCf}
              />
            </div>
          </div>

          <div className="lab-lbl__kpis" aria-live="polite">
            <div className="lab-lbl__kpi">
              <span className="lab-lbl__kpi-label">不均衡度 E·ΣfᵢPᵢ（1.00 最优）</span>
              <b className="lab-lbl__kpi-val">{capRes.imbalanceIndex.toFixed(2)} / 4.00</b>
            </div>
            <div className="lab-lbl__kpi">
              <span className="lab-lbl__kpi-label">辅助损失 L_aux</span>
              <b className="lab-lbl__kpi-val">{capRes.auxLoss.toFixed(4)}</b>
            </div>
            <div className="lab-lbl__kpi">
              <span className="lab-lbl__kpi-label">单专家容量上限</span>
              <b className="lab-lbl__kpi-val">{capRes.expertCapacity} 词元/专家</b>
            </div>
            <div className="lab-lbl__kpi">
              <span className="lab-lbl__kpi-label">词元丢弃率 / 空槽浪费</span>
              <b className="lab-lbl__kpi-val">
                {(capRes.dropRate * 100).toFixed(0)}% / {(capRes.paddingWasteRate * 100).toFixed(0)}
                %
              </b>
            </div>
          </div>

          <div className="lab-lbl__chart-box" aria-live="polite">
            <div className="lab-lbl__cap-header">
              <span>
                批次共 100 个词元分派给 4 个专家（虚线 = 容量上限 {capRes.expertCapacity}）
              </span>
              <span className="lab-lbl__legend">
                <i className="lab-lbl__swatch lab-lbl__swatch--ok" />
                正常计算
                <i className="lab-lbl__swatch lab-lbl__swatch--drop" />
                超限丢弃（走残差跳过）
              </span>
            </div>
            <div className="lab-lbl__bars">
              {counts.map((c, idx) => {
                const kept = Math.min(c, capRes.expertCapacity);
                const dropped = Math.max(0, c - capRes.expertCapacity);
                const keptPct = (kept / maxBarTokens) * 100;
                const dropPct = (dropped / maxBarTokens) * 100;
                const capPct = (capRes.expertCapacity / maxBarTokens) * 100;
                return (
                  <div key={idx} className="lab-lbl__bar-row">
                    <span className="lab-lbl__bar-name">专家 {idx + 1}</span>
                    <div className="lab-lbl__bar-track">
                      <div className="lab-lbl__bar-kept" style={{ width: `${keptPct}%` }} />
                      {dropped > 0 ? (
                        <div className="lab-lbl__bar-drop" style={{ width: `${dropPct}%` }} />
                      ) : null}
                      <div
                        className="lab-lbl__cap-line"
                        style={{ left: `${capPct}%` }}
                        aria-hidden="true"
                      />
                    </div>
                    <span className="lab-lbl__bar-num">
                      {c} 词{dropped > 0 ? `（丢 ${dropped}）` : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="lab-lbl__readout" aria-live="polite">
            当前配置下 4 个专家分得 <b>[{counts.join(', ')}]</b> 个词元，单专家容量上限为{' '}
            <b>{capRes.expertCapacity}</b>，共丢弃 <b>{capRes.totalDropped}</b> 个词元（丢弃率{' '}
            <b>{(capRes.dropRate * 100).toFixed(0)}%</b>），同时有{' '}
            <b>{(capRes.paddingWasteRate * 100).toFixed(0)}%</b> 的静态槽位被空填浪费。提高 CF
            可减少丢词但增加空算，根治仍需让路由器学会把负载压向 25% 均线。
          </p>
        </>
      ) : (
        <>
          <div className="lab-lbl__controls">
            <ToggleGroup
              aria-label="选择负载均衡策略"
              options={STRATEGY_OPTIONS}
              value={strategy}
              onChange={(k) => {
                if (isBalanceStrategy(k)) setStrategy(k);
              }}
            />
          </div>

          <div className="lab-lbl__kpis" aria-live="polite">
            <div className="lab-lbl__kpi">
              <span className="lab-lbl__kpi-label">第 50 步最热专家负载</span>
              <b className="lab-lbl__kpi-val">
                {(activeSummary.finalMaxLoad * 100).toFixed(1)}%（理想 25.0%）
              </b>
            </div>
            <div className="lab-lbl__kpi">
              <span className="lab-lbl__kpi-label">第 50 步主语言模型损失</span>
              <b className="lab-lbl__kpi-val">{activeSummary.finalLmLoss.toFixed(3)}</b>
            </div>
            <div className="lab-lbl__kpi">
              <span className="lab-lbl__kpi-label">
                {strategy === 'none' ? '相对动态偏置的损失恶化' : '相对无均衡的损失改善'}
              </span>
              <b className="lab-lbl__kpi-val">
                {strategy === 'none'
                  ? `+${(activeSummary.finalLmLoss - biasSummary.finalLmLoss).toFixed(3)}`
                  : (noneSummary.finalLmLoss - activeSummary.finalLmLoss).toFixed(3)}
              </b>
            </div>
          </div>

          <div className="lab-lbl__plots">
            <div className="lab-lbl__plot-card">
              <div className="lab-lbl__plot-title">
                最热专家负载占比演变（示意仿真，越贴近 25% 越均衡）
              </div>
              <LinePlot
                aria-label="最热专家负载占比随训练步数演变"
                height={185}
                marginLeft={48}
                x={{
                  domain: [0, 50],
                  ticks: [0, 10, 20, 30, 40, 50],
                  label: '训练步数',
                }}
                y={{
                  domain: [0.2, 1.0],
                  ticks: [0.25, 0.5, 0.75, 1.0],
                  format: (v) => `${Math.round(v * 100)}%`,
                  label: '最大负载',
                }}
                series={[
                  {
                    key: 'ideal',
                    variant: 'reference',
                    points: [
                      { x: 0, y: 0.25 },
                      { x: 50, y: 0.25 },
                    ],
                    label: { text: '理想 25%', at: { x: 42, y: 0.25 }, placement: 'above' },
                  },
                  {
                    key: 'active-load',
                    variant: 'main',
                    points: activeSummary.points.map((p) => ({ x: p.step, y: p.maxLoad })),
                    label: {
                      text: `${(activeSummary.finalMaxLoad * 100).toFixed(0)}%`,
                      at: { x: 50, y: activeSummary.finalMaxLoad },
                      placement: 'above',
                    },
                  },
                ]}
              />
            </div>

            <div className="lab-lbl__plot-card">
              <div className="lab-lbl__plot-title">
                主语言模型损失曲线（虚线 = 无辅助损失动态偏置对照）
              </div>
              <LinePlot
                aria-label="主语言模型损失随训练步数演变"
                height={185}
                marginLeft={48}
                x={{
                  domain: [0, 50],
                  ticks: [0, 10, 20, 30, 40, 50],
                  label: '训练步数',
                }}
                y={{
                  domain: [1.9, 3.2],
                  ticks: [2.0, 2.4, 2.8, 3.2],
                  format: (v) => v.toFixed(1),
                  label: '主损失',
                }}
                series={[
                  {
                    key: 'bias-ref',
                    variant: 'reference',
                    points: biasSummary.points.map((p) => ({ x: p.step, y: p.lmLoss })),
                    label: {
                      text: '动态偏置',
                      at: { x: 46, y: biasSummary.finalLmLoss },
                      placement: 'below',
                    },
                  },
                  {
                    key: 'active-loss',
                    variant: 'main',
                    points: activeSummary.points.map((p) => ({ x: p.step, y: p.lmLoss })),
                    label: {
                      text: activeSummary.finalLmLoss.toFixed(2),
                      at: { x: 50, y: activeSummary.finalLmLoss },
                      placement: 'above',
                    },
                  },
                ]}
              />
            </div>
          </div>

          <p className="lab-lbl__readout" aria-live="polite">
            {activeSummary.verdict}
          </p>
        </>
      )}
    </div>
  );
}
