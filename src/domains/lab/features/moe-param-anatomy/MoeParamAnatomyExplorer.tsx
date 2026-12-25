import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  buildMoeAnatomyView,
  formatGiBOrTiB,
  formatParamsB,
  MOE_ANATOMY_OPTIONS,
} from './functions/moe-param-anatomy';
import './MoeParamAnatomyExplorer.css';

/** 6.1 真实开源 MoE 模型总参数、激活参数与显存剪刀差解剖实验。 */
export function MoeParamAnatomyExplorer() {
  const [modelKey, setModelKey] = useState<string>('mixtral-8x7b');
  const view = buildMoeAnatomyView(modelKey);
  const { stats } = view;

  return (
    <div className="lab-mpa">
      <div className="lab-mpa__controls">
        <ToggleGroup
          aria-label="选择真实 MoE 模型"
          options={MOE_ANATOMY_OPTIONS}
          value={modelKey}
          onChange={setModelKey}
        />
      </div>

      <div className="lab-mpa__kpis" aria-live="polite">
        <div className="lab-mpa__kpi">
          <span className="lab-mpa__kpi-label">总参数量 N_total</span>
          <b className="lab-mpa__kpi-val">{formatParamsB(stats.totalParamsB)}</b>
        </div>
        <div className="lab-mpa__kpi">
          <span className="lab-mpa__kpi-label">单词元激活 N_active</span>
          <b className="lab-mpa__kpi-val">
            {formatParamsB(stats.activeParamsB)}（{(stats.activeRatio * 100).toFixed(1)}%）
          </b>
        </div>
        <div className="lab-mpa__kpi">
          <span className="lab-mpa__kpi-label">全部路由器参数（占比）</span>
          <b className="lab-mpa__kpi-val">
            {stats.routerParamsM.toFixed(1)}M（{stats.routerSharePct.toFixed(3)}%）
          </b>
        </div>
        <div className="lab-mpa__kpi">
          <span className="lab-mpa__kpi-label">权重显存（BF16 / 混精度）</span>
          <b className="lab-mpa__kpi-val">
            {formatGiBOrTiB(stats.bf16TotalGiB)} / {formatGiBOrTiB(stats.mixedFp4Fp8GiB)}
          </b>
        </div>
      </div>

      <div className="lab-mpa__panels">
        <div className="lab-mpa__panel">
          <div className="lab-mpa__panel-title">算力与显存的“剪刀差”：总参数 vs. 单词元激活</div>
          <div className="lab-mpa__bars">
            <ValueBars
              aria-label="总参数量与单词元激活参数对比"
              role="q"
              bars={view.comparisonRows.map((r) => ({
                key: r.key,
                label: r.label,
                ratio: stats.totalParamsB > 0 ? r.value / stats.totalParamsB : 0,
                valueText: r.formatted,
              }))}
            />
          </div>
        </div>

        <div className="lab-mpa__panel">
          <div className="lab-mpa__panel-title">
            结构拆解（{stats.totalLayers} 层：
            {stats.denseLayers > 0
              ? `前 ${stats.denseLayers} 稠密层 + ${stats.totalLayers - stats.denseLayers} MoE 层`
              : '全层 MoE'}
            ；{stats.sharedExperts > 0 ? `${stats.sharedExperts} 共享 + ` : ''}
            {stats.routedExperts} 选 {stats.activeRouted}）
          </div>
          <div className="lab-mpa__bars">
            <ValueBars
              aria-label="MoE 模型各模块参数拆解"
              role="ink"
              bars={view.breakdownRows.map((r) => ({
                key: r.key,
                label: r.label,
                ratio: stats.totalParamsB > 0 ? r.value / stats.totalParamsB : 0,
                valueText: r.formatted,
              }))}
            />
          </div>
        </div>
      </div>

      <p className="lab-mpa__readout" aria-live="polite">
        <b>
          {stats.name}（{stats.year}）
        </b>
        ：{stats.note} 单词元前向/反向浮点算力仅为同等总参数稠密模型的{' '}
        <b>1 / {view.computeSavingsFactor.toFixed(1)}</b>
        ，但 BF16 推理权重仍需装入全部 <b>{formatGiBOrTiB(stats.bf16TotalGiB)}</b>（若按 MiniMax-M4
        思路将占大头的路由专家压到 FP4、其余保留 FP8，理论权重显存可降至约{' '}
        <b>{formatGiBOrTiB(stats.mixedFp4Fp8GiB)}</b>）。
      </p>
    </div>
  );
}
