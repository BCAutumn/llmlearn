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

/** 6.6 稠密 vs 粗粒度 MoE vs 细粒度 MoE 工程选型权衡工作台。 */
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
            className={`lab-mtw__card ${card.tag === '推荐' ? 'lab-mtw__card--top' : ''}`}
          >
            <div className="lab-mtw__card-head">
              <div>
                <strong>{card.name}</strong>
                <div className="lab-mtw__example">{card.example}</div>
              </div>
              <span
                className={`lab-mtw__badge ${
                  card.tag === '推荐'
                    ? 'lab-mtw__badge--top'
                    : card.tag === '谨慎评估'
                      ? 'lab-mtw__badge--warn'
                      : ''
                }`}
              >
                {card.tag} · {card.score}
              </span>
            </div>
            <div className="lab-mtw__meter" aria-hidden="true">
              <div className="lab-mtw__meter-fill" style={{ width: `${card.score}%` }} />
            </div>
            <p className="lab-mtw__item">
              <b>主要优势：</b>
              {card.pros}
            </p>
            <p className="lab-mtw__item">
              <b>核心代价：</b>
              {card.risk}
            </p>
          </div>
        ))}
      </div>

      <p className="lab-mtw__readout" aria-live="polite">
        <b>选型结论（教学示意评分）：</b>
        {res.summary}
      </p>
    </div>
  );
}
