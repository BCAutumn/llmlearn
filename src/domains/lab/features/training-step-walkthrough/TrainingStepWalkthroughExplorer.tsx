import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import {
  evaluatePackedSample,
  isStepLabTab,
  simulateTwoWordUpdates,
  STEP_LAB_TABS,
  type StepLabTab,
} from './functions/training-step-walkthrough';
import './TrainingStepWalkthroughExplorer.css';

const MASK_OPTIONS = [
  { key: 'on', label: '开启文档边界隔离（标准做法）' },
  { key: 'off', label: '关闭边界隔离（对照噪声损失）' },
] as const;

const STEP_OPTIONS = [
  { key: '0', label: '更新前（第 0 步）' },
  { key: '1', label: '更新 1 步' },
  { key: '2', label: '更新 2 步' },
  { key: '3', label: '更新 3 步' },
] as const;

/** 5.2 一条训练样本如何变成一次参数更新：8 词元打包损失核对 + 位置 2 梯度下降步进。 */
export function TrainingStepWalkthroughExplorer() {
  const [tab, setTab] = useState<StepLabTab>('sequence');
  const [maskCrossDoc, setMaskCrossDoc] = useState<boolean>(true);
  const [selectedPos, setSelectedPos] = useState<number>(2);
  const [lr, setLr] = useState<number>(0.5);
  const [stepCount, setStepCount] = useState<number>(1);

  const summary = evaluatePackedSample(maskCrossDoc);
  const activeRow = summary.rows.find((r) => r.pos === selectedPos) ?? summary.rows[0];

  const updateHistory = simulateTwoWordUpdates(lr, stepCount);
  const initialState = updateHistory[0];
  const currentState = updateHistory[updateHistory.length - 1] ?? initialState;

  return (
    <div className="lab-tsw">
      <ToggleGroup
        aria-label="切换单样本训练步骤视图"
        options={STEP_LAB_TABS}
        value={tab}
        onChange={(k) => {
          if (isStepLabTab(k)) setTab(k);
        }}
      />

      {tab === 'sequence' ? (
        <>
          <div className="lab-tsw__controls">
            <ToggleGroup
              aria-label="切换文档边界损失掩码"
              options={MASK_OPTIONS}
              value={maskCrossDoc ? 'on' : 'off'}
              onChange={(k) => setMaskCrossDoc(k === 'on')}
            />
          </div>

          <div className="lab-tsw__kpis" aria-live="polite">
            <div className="lab-tsw__kpi">
              <span className="lab-tsw__kpi-label">有效预测位置</span>
              <b className="lab-tsw__kpi-val">{summary.validTargets} / 8</b>
            </div>
            <div className="lab-tsw__kpi">
              <span className="lab-tsw__kpi-label">总损失（比特）</span>
              <b className="lab-tsw__kpi-val">{summary.totalBits.toFixed(2)} bits</b>
            </div>
            <div className="lab-tsw__kpi">
              <span className="lab-tsw__kpi-label">平均损失</span>
              <b className="lab-tsw__kpi-val">
                {summary.avgBits.toFixed(2)} bits（{summary.avgNats.toFixed(2)} nats）
              </b>
            </div>
            <div className="lab-tsw__kpi">
              <span className="lab-tsw__kpi-label">困惑度 2^平均损失</span>
              <b className="lab-tsw__kpi-val">{summary.perplexity.toFixed(2)}</b>
            </div>
          </div>

          <div className="lab-tsw__seq-grid" role="list" aria-label="8 个词元位置的逐位损失">
            {summary.rows.map((row) => {
              const isSelected = row.pos === activeRow?.pos;
              return (
                <button
                  key={row.pos}
                  type="button"
                  role="listitem"
                  aria-pressed={isSelected}
                  className={`lab-tsw__cell ${isSelected ? 'lab-tsw__cell--selected' : ''} ${
                    !row.active ? 'lab-tsw__cell--masked' : ''
                  }`}
                  onClick={() => setSelectedPos(row.pos)}
                >
                  <span className="lab-tsw__cell-pos">
                    位置 {row.pos} · 篇 {row.docId}
                  </span>
                  <strong className="lab-tsw__cell-tok">
                    {row.inputToken} → {row.targetToken}
                  </strong>
                  <span className="lab-tsw__cell-stat">
                    {row.active && row.prob !== null && row.bits !== null
                      ? `p = ${row.prob} · ${row.bits.toFixed(0)} bit`
                      : '忽略（掩码=0）'}
                  </span>
                </button>
              );
            })}
          </div>

          {activeRow && (
            <div className="lab-tsw__detail" aria-live="polite">
              <div className="lab-tsw__detail-head">
                <strong>
                  位置 {activeRow.pos}：{activeRow.inputToken} → 预测「{activeRow.targetToken}」
                </strong>
                <span>{activeRow.note}</span>
              </div>
              <p className="lab-tsw__readout">
                由于因果掩码（与文档隔离掩码）的遮蔽，位置 {activeRow.pos} 在做预测时
                <b>只能看见上文：[{activeRow.visibleTokens.join('、')}]</b>
                ，完全看不到后面的正确答案「{activeRow.targetToken}
                」，因此把整条序列一次送进网络并行算完 8 个位置并不会泄露答案。
                {activeRow.active && activeRow.prob !== null && activeRow.bits !== null
                  ? ` 本位置给正确词的概率为 ${activeRow.prob}，对应损失 −log₂(${activeRow.prob}) = ${activeRow.bits.toFixed(1)} 比特。`
                  : ' 本位置不参与平均损失，也不会向参数回传梯度。'}
              </p>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="lab-tsw__controls">
            <ToggleGroup
              aria-label="选择梯度下降更新步数"
              options={STEP_OPTIONS}
              value={String(stepCount)}
              onChange={(k) => setStepCount(Number(k))}
            />
            <Slider
              label="学习率 η"
              labelWidth="5.4em"
              min={0.1}
              max={1.2}
              step={0.1}
              value={lr}
              valueText={`η = ${lr.toFixed(1)}`}
              onChange={setLr}
            />
          </div>

          {initialState && currentState && (
            <>
              <div className="lab-tsw__kpis" aria-live="polite">
                <div className="lab-tsw__kpi">
                  <span className="lab-tsw__kpi-label">第 0 步正确词梯度</span>
                  <b className="lab-tsw__kpi-val">p − 1 = 0.25 − 1 = −0.75</b>
                </div>
                <div className="lab-tsw__kpi">
                  <span className="lab-tsw__kpi-label">「苹果」概率变化</span>
                  <b className="lab-tsw__kpi-val">
                    {(initialState.pTarget * 100).toFixed(1)}% →{' '}
                    {(currentState.pTarget * 100).toFixed(1)}%
                  </b>
                </div>
                <div className="lab-tsw__kpi">
                  <span className="lab-tsw__kpi-label">位置 2 损失变化</span>
                  <b className="lab-tsw__kpi-val">
                    {initialState.lossBits.toFixed(2)} → {currentState.lossBits.toFixed(2)} bits
                  </b>
                </div>
                <div className="lab-tsw__kpi">
                  <span className="lab-tsw__kpi-label">当前一步梯度（苹果 / 香蕉）</span>
                  <b className="lab-tsw__kpi-val">
                    {currentState.gradTarget.toFixed(3)} / +{currentState.gradOther.toFixed(3)}
                  </b>
                </div>
              </div>

              <div className="lab-tsw__bars" aria-live="polite">
                <div className="lab-tsw__bar-row">
                  <span className="lab-tsw__bar-name">正确词「苹果」</span>
                  <div className="lab-tsw__bar-track">
                    <div
                      className="lab-tsw__bar-fill lab-tsw__bar-fill--target"
                      style={{ width: `${currentState.pTarget * 100}%` }}
                    />
                  </div>
                  <span className="lab-tsw__bar-val">
                    p = {(currentState.pTarget * 100).toFixed(1)}% · z ={' '}
                    {currentState.zTarget.toFixed(3)}
                  </span>
                </div>
                <div className="lab-tsw__bar-row">
                  <span className="lab-tsw__bar-name">干扰词「香蕉」</span>
                  <div className="lab-tsw__bar-track">
                    <div
                      className="lab-tsw__bar-fill lab-tsw__bar-fill--other"
                      style={{ width: `${currentState.pOther * 100}%` }}
                    />
                  </div>
                  <span className="lab-tsw__bar-val">
                    p = {(currentState.pOther * 100).toFixed(1)}% · z ={' '}
                    {currentState.zOther.toFixed(3)}
                  </span>
                </div>
              </div>

              <p className="lab-tsw__readout" aria-live="polite">
                在位置 2（「喜欢」→「苹果」）的简化两词输出层中，更新前「苹果」的打分{' '}
                <b>z = 0.000</b>、概率为 <b>25.0%</b>（损失 2.00 比特）。自然对数交叉熵对正确词
                logits 的偏导精确等于 <b>0.25 − 1 = −0.75</b>（负号说明往增大方向调可降损失）。以
                <b> η = {lr.toFixed(1)}</b> 执行 <b>{stepCount}</b> 步梯度下降后，「苹果」得分升至{' '}
                <b>{currentState.zTarget.toFixed(3)}</b>，预测概率提高到{' '}
                <b>{(currentState.pTarget * 100).toFixed(1)}%</b>，损失压低至{' '}
                <b>{currentState.lossBits.toFixed(2)} 比特</b>
                。真实模型里，全部 6 个有效位置产生的梯度会同时累加到同一套共享权重上再统一更新。
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}
