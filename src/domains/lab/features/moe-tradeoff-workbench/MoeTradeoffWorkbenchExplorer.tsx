import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import {
  evaluateMoeTradeoff,
  HARDWARE_OPTIONS,
  isHardwareTier,
  isServingLoad,
  isTrainingRegime,
  REGIME_OPTIONS,
  SERVING_OPTIONS,
  type HardwareTier,
  type ServingLoad,
  type TrainingRegime,
} from './functions/moe-tradeoff-workbench';
import './MoeTradeoffWorkbenchExplorer.css';

/** 6.7 稠密 vs 粗粒度 MoE vs 细粒度 MoE 工程可行性与瓶颈核对工作台（取消主观百分制，先核验物理约束）。 */
export function MoeTradeoffWorkbenchExplorer() {
  const [hardware, setHardware] = useState<HardwareTier>('cluster');
  const [serving, setServing] = useState<ServingLoad>('api-b128');
  const [regime, setRegime] = useState<TrainingRegime>('scratch-large');

  const res = evaluateMoeTradeoff(hardware, serving, regime);

  return (
    <div className="lab-mtw">
      <div className="lab-mtw__controls">
        <ToggleGroup
          aria-label="选择目标硬件显存规模"
          options={HARDWARE_OPTIONS}
          value={hardware}
          onChange={(k) => {
            if (isHardwareTier(k)) setHardware(k);
          }}
        />
        <ToggleGroup
          aria-label="选择推理并发场景"
          options={SERVING_OPTIONS}
          value={serving}
          onChange={(k) => {
            if (isServingLoad(k)) setServing(k);
          }}
        />
        <ToggleGroup
          aria-label="选择训练与微调阶段"
          options={REGIME_OPTIONS}
          value={regime}
          onChange={(k) => {
            if (isTrainingRegime(k)) setRegime(k);
          }}
        />
      </div>

      <div className="lab-mtw__cards" aria-live="polite">
        {res.cards.map((card) => (
          <div
            key={card.key}
            className={`lab-mtw__card ${
              card.feasibility === 'feasible-preferred'
                ? 'lab-mtw__card--top'
                : card.feasibility === 'infeasible'
                  ? 'lab-mtw__card--blocked'
                  : ''
            }`}
          >
            <div className="lab-mtw__card-head">
              <div>
                <strong>{card.name}</strong>
                <div className="lab-mtw__example">{card.realisticScale}</div>
              </div>
              <span
                className={`lab-mtw__badge ${
                  card.feasibility === 'feasible-preferred'
                    ? 'lab-mtw__badge--top'
                    : card.feasibility === 'infeasible'
                      ? 'lab-mtw__badge--warn'
                      : ''
                }`}
              >
                {card.badge}
              </span>
            </div>
            <p className="lab-mtw__item">
              <b>可行性与显存约束：</b>
              {card.constraint}
            </p>
            <p className="lab-mtw__item">
              <b>主要工程瓶颈：</b>
              {card.bottleneck}
            </p>
          </div>
        ))}
      </div>

      <p className="lab-mtw__readout" aria-live="polite">
        <b>可行性与选型核对：</b>
        {res.summary}
      </p>
    </div>
  );
}
