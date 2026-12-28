import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { type RouterGatingMode } from '../../shared/math/moe';
import {
  EXPERT_DIVERSITY_OPTIONS,
  GATE_MULTIPLY_OPTIONS,
  GATING_MODE_OPTIONS,
  isGatingMode,
  parseTopK,
  ROUTER_TOKEN_PRESETS,
  runRouterDemo,
  TOP_K_OPTIONS,
  TOY_FOUR_EXPERTS,
} from './functions/moe-router-stepper';
import './MoeRouterStepperExplorer.css';

/** 6.2 路由器逐步骤手算实验：点积打分 → Top-K 筛选 → 门控加权与梯度通断检查。 */
export function MoeRouterStepperExplorer() {
  const [presetKey, setPresetKey] = useState<string>('syntax');
  const [x0, setX0] = useState<number>(1.0);
  const [x1, setX1] = useState<number>(0.5);
  const [topK, setTopK] = useState<1 | 2 | 4>(2);
  const [mode, setMode] = useState<RouterGatingMode>('softmax-topk');
  const [multiplyGate, setMultiplyGate] = useState<boolean>(true);
  const [identicalExperts, setIdenticalExperts] = useState<boolean>(false);

  const applyPreset = (key: string) => {
    const found = ROUTER_TOKEN_PRESETS.find((p) => p.key === key);
    if (!found) return;
    setPresetKey(found.key);
    setX0(found.vector[0]);
    setX1(found.vector[1]);
  };

  const res = runRouterDemo(x0, x1, topK, mode, multiplyGate, identicalExperts);
  const selectedSet = new Set(res.selectedIndices);

  return (
    <div className="lab-mrs">
      <div className="lab-mrs__controls">
        <ToggleGroup
          aria-label="选择示意输入词元"
          options={ROUTER_TOKEN_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
          value={presetKey}
          onChange={applyPreset}
        />

        <div className="lab-mrs__sliders">
          <Slider
            label="输入特征 x₁"
            min={-1.5}
            max={1.5}
            step={0.1}
            value={x0}
            valueText={formatNumber(x0, 1)}
            onChange={(v) => {
              setX0(v);
              setPresetKey('');
            }}
          />
          <Slider
            label="输入特征 x₂"
            min={-1.5}
            max={1.5}
            step={0.1}
            value={x1}
            valueText={formatNumber(x1, 1)}
            onChange={(v) => {
              setX1(v);
              setPresetKey('');
            }}
          />
        </div>

        <div className="lab-mrs__toggles">
          <ToggleGroup
            aria-label="选择激活专家数量 Top-K"
            options={TOP_K_OPTIONS}
            value={String(topK)}
            onChange={(k) => setTopK(parseTopK(k))}
          />
          <ToggleGroup
            aria-label="选择门控归一化方式"
            options={GATING_MODE_OPTIONS}
            value={mode}
            onChange={(k) => {
              if (isGatingMode(k)) setMode(k);
            }}
          />
          <ToggleGroup
            aria-label="切换是否乘回门控权重"
            options={GATE_MULTIPLY_OPTIONS}
            value={multiplyGate ? 'on' : 'off'}
            onChange={(k) => setMultiplyGate(k === 'on')}
          />
          <ToggleGroup
            aria-label="切换专家分化状态或对称相同专家"
            options={EXPERT_DIVERSITY_OPTIONS}
            value={identicalExperts ? 'identical' : 'differentiated'}
            onChange={(k) => setIdenticalExperts(k === 'identical')}
          />
        </div>
      </div>

      <div className="lab-mrs__grid" aria-live="polite">
        {TOY_FOUR_EXPERTS.map((expert, idx) => {
          const active = selectedSet.has(idx);
          const logit = res.logits[idx] ?? 0;
          const gate = res.gateWeights[idx] ?? 0;
          const outVec = res.expertOutputs[idx] ?? [0, 0];
          const usedWeight = active ? (multiplyGate ? gate : 1 / topK) : 0;
          return (
            <div
              key={expert.id}
              className={`lab-mrs__card ${active ? 'lab-mrs__card--active' : 'lab-mrs__card--idle'}`}
            >
              <div className="lab-mrs__card-head">
                <strong>{expert.label}</strong>
                <span className="lab-mrs__badge">{active ? '已激活' : '跳过省算力'}</span>
              </div>
              <div className="lab-mrs__card-row">
                <span>路由列 w_{idx + 1}</span>
                <code>
                  [{formatNumber(expert.gateWeight[0], 1)}, {formatNumber(expert.gateWeight[1], 1)}]
                </code>
              </div>
              <div className="lab-mrs__card-row">
                <span>① 打分 z = x·w</span>
                <code>{formatNumber(logit, 2)}</code>
              </div>
              <div className="lab-mrs__card-row">
                <span>② 门控系数 g</span>
                <code>{active ? usedWeight.toFixed(3) : '0.000'}</code>
              </div>
              <div className="lab-mrs__bar-track" aria-hidden="true">
                <div
                  className="lab-mrs__bar-fill"
                  style={{ width: `${Math.min(100, usedWeight * 100)}%` }}
                />
              </div>
              <div className="lab-mrs__card-row">
                <span>③ 专家输出 E(x)</span>
                <code>
                  {active
                    ? `[${formatNumber(outVec[0], 2)}, ${formatNumber(outVec[1], 2)}]`
                    : '未执行'}
                </code>
              </div>
            </div>
          );
        })}
      </div>

      <div
        className={`lab-mrs__status ${res.hasRouterGradient ? 'lab-mrs__status--ok' : 'lab-mrs__status--warn'}`}
        aria-live="polite"
      >
        <div className="lab-mrs__status-head">
          <span>
            合成输出 y = [{formatNumber(res.combinedOutput[0], 3)},{' '}
            {formatNumber(res.combinedOutput[1], 3)}] · 残差 x + y = [
            {formatNumber(x0 + res.combinedOutput[0], 3)},{' '}
            {formatNumber(x1 + res.combinedOutput[1], 3)}]（激活 {topK} / 4 专家）
          </span>
          <strong>{res.hasRouterGradient ? '路由梯度：畅通' : '路由梯度：归零断裂'}</strong>
        </div>
        <p className="lab-mrs__readout">{res.gradientReason}</p>
      </div>
    </div>
  );
}
