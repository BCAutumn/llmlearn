import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  buildGranularityView,
  formatCombinationCount,
  parseSharedCount,
  parseSplitFactor,
  REAL_COMBINATORICS_REFS,
  SHARED_OPTIONS,
  SPLIT_OPTIONS,
} from './functions/fine-grained-combinatorics';
import './FineGrainedCombinatoricsExplorer.css';

/** 6.4 细粒度专家切分与共享专家组合灵活性实验。 */
export function FineGrainedCombinatoricsExplorer() {
  const [split, setSplit] = useState<1 | 2 | 4 | 8>(1);
  const [shared, setShared] = useState<0 | 1 | 2>(0);

  const res = buildGranularityView(split, shared);

  // 生成视觉格子：展示总 FFN 容量固定为 100%，只是切得更细、共享槽始终点亮
  const slots = Array.from({ length: res.totalSubExperts }, (_, idx) => {
    if (idx < res.sharedCount) return 'shared';
    if (idx < res.activeSubExperts) return 'routed-active';
    return 'routed-idle';
  });

  return (
    <div className="lab-fgc">
      <div className="lab-fgc__controls">
        <ToggleGroup
          aria-label="选择细粒度切分倍数 m"
          options={SPLIT_OPTIONS}
          value={String(split)}
          onChange={(k) => setSplit(parseSplitFactor(k))}
        />
        <ToggleGroup
          aria-label="选择常驻共享专家数量"
          options={SHARED_OPTIONS}
          value={String(shared)}
          onChange={(k) => setShared(parseSharedCount(k))}
        />
      </div>

      <div className="lab-fgc__kpis" aria-live="polite">
        <div className="lab-fgc__kpi">
          <span className="lab-fgc__kpi-label">总参 / 激活算力（恒定对照）</span>
          <b className="lab-fgc__kpi-val">100% 总参 / 25% 激活</b>
        </div>
        <div className="lab-fgc__kpi">
          <span className="lab-fgc__kpi-label">单专家中间宽度</span>
          <b className="lab-fgc__kpi-val">{res.singleExpertWidthPct.toFixed(1)}% 原宽度</b>
        </div>
        <div className="lab-fgc__kpi">
          <span className="lab-fgc__kpi-label">实际专家结构</span>
          <b className="lab-fgc__kpi-val">
            {res.sharedCount > 0 ? `${res.sharedCount} 共享 + ` : ''}
            {res.routedTotal} 选 {res.routedActive}
          </b>
        </div>
        <div className="lab-fgc__kpi">
          <span className="lab-fgc__kpi-label">可选路由专家组合数</span>
          <b className="lab-fgc__kpi-val">{formatCombinationCount(res)}</b>
        </div>
      </div>

      <div className="lab-fgc__grid-box" aria-live="polite">
        <div className="lab-fgc__grid-head">
          <span>同等 FFN 面积切成 {res.totalSubExperts} 个小专家（每次恰好点亮总面积的 25%）</span>
          <span className="lab-fgc__legend">
            <i className="lab-fgc__dot lab-fgc__dot--shared" />
            共享常驻
            <i className="lab-fgc__dot lab-fgc__dot--active" />
            本词元路由选中
            <i className="lab-fgc__dot lab-fgc__dot--idle" />
            本步跳过
          </span>
        </div>
        <div
          className="lab-fgc__blocks"
          style={{
            gridTemplateColumns: `repeat(${Math.min(16, res.totalSubExperts)}, minmax(0, 1fr))`,
          }}
        >
          {slots.map((kind, i) => (
            <span key={i} className={`lab-fgc__block lab-fgc__block--${kind}`} />
          ))}
        </div>
      </div>

      <div className="lab-fgc__refs">
        <div className="lab-fgc__refs-title">
          真实 MoE 模型路由组合规模对照（按对数刻度 log₁₀ 比较）
        </div>
        <div className="lab-fgc__bars">
          <ValueBars
            aria-label="真实 MoE 模型路由组合数对数规模"
            role="k"
            bars={REAL_COMBINATORICS_REFS.map((r) => ({
              key: r.key,
              label: r.label,
              ratio: r.log10Comb / 15,
              valueText: r.formatted,
            }))}
          />
        </div>
      </div>

      <p className="lab-fgc__readout" aria-live="polite">
        {split === 1 && shared === 2
          ? '提示：粗粒度 8 选 2 仅有 2 个激活名额，须至少留 1 个给路由专家，因此自动上限为 1 共享 + 7 选 1。'
          : null}
        保持总参数与单词元算力丝毫不变，把每层专家切细 <b>{res.splitFactor}×</b>
        {res.sharedCount > 0 ? `并划出 ${res.sharedCount} 个常驻共享专家` : '且全部参与路由'}
        后，路由可选组合数达到 <b>{formatCombinationCount(res)}</b>
        {res.gainOverCoarse > 1.05
          ? `（约为粗粒度 8 选 2 的 ${
              res.gainOverCoarse >= 1e6
                ? res.gainOverCoarse.toExponential(1)
                : Math.round(res.gainOverCoarse).toLocaleString()
            } 倍）`
          : ''}
        。
        {res.sharedCount > 0
          ? `其中 ${res.sharedActiveSharePct.toFixed(0)}% 的激活 FFN 容量由共享专家稳定承担通用语法，使剩余 ${res.routedTotal} 个路由专家减少重复记忆。`
          : '不设共享专家时全部激活容量都交由路由器动态调配，配合全局批次负载均衡（如 Qwen3）同样能实现细粒度分化。'}
      </p>
    </div>
  );
}
