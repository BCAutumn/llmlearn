import { useMemo, useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatSigned } from '../../shared/math/alignment';
import {
  buildBtCurvePoints,
  computeShiftedBtView,
  INITIAL_TOY_PAIRS,
  isRewardLabTab,
  MARGIN_OPTIONS,
  RM_PARADIGMS,
  stepToyRewardPairs,
  TAB_OPTIONS,
  type RewardLabTab,
  type ToyPairState,
} from './functions/reward-model-lab';
import './RewardModelLabExplorer.css';

const CURVE_WIDTH = 440;
const CURVE_HEIGHT = 170;
const PAD_L = 42;
const PAD_R = 16;
const PAD_T = 14;
const PAD_B = 28;

function xToSvg(x: number): number {
  const clamped = Math.max(-5, Math.min(5, x));
  return PAD_L + ((clamped + 5) / 10) * (CURVE_WIDTH - PAD_L - PAD_R);
}

function yToSvg(prob: number): number {
  return CURVE_HEIGHT - PAD_B - prob * (CURVE_HEIGHT - PAD_T - PAD_B);
}

/** 8.2 奖励模型实验室：Bradley-Terry 打分与平移不变性检验、迷你裁判训练步进与生成式裁判对照。 */
export function RewardModelLabExplorer() {
  const [tab, setTab] = useState<RewardLabTab>('bt-calc');
  const [rawChosen, setRawChosen] = useState(2.0);
  const [rawRejected, setRawRejected] = useState(0.0);
  const [shift, setShift] = useState(0.0);
  const [marginKey, setMarginKey] = useState('0');

  const [stepCount, setStepCount] = useState(0);
  const [lr, setLr] = useState(0.6);
  const [pairs, setPairs] = useState<readonly ToyPairState[]>(INITIAL_TOY_PAIRS);

  const margin = Number(marginKey);
  const view = computeShiftedBtView(rawChosen, rawRejected, shift, margin);

  const curvePath = useMemo(() => {
    const pts = buildBtCurvePoints();
    return pts
      .map(
        (pt, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${xToSvg(pt.x).toFixed(1)} ${yToSvg(pt.prob).toFixed(1)}`,
      )
      .join(' ');
  }, []);

  const dotX = xToSvg(view.effectiveDiff);
  const dotY = yToSvg(view.winProb);

  const runSteps = (count: number) => {
    setPairs((prev) => {
      let next = prev;
      for (let i = 0; i < count; i += 1) {
        next = stepToyRewardPairs(next, lr);
      }
      return next;
    });
    setStepCount((n) => n + count);
  };

  const resetTrain = () => {
    setPairs(INITIAL_TOY_PAIRS);
    setStepCount(0);
  };

  return (
    <div className="lab-rm">
      <div className="lab-rm__tabs">
        <ToggleGroup
          aria-label="切换奖励模型实验视图"
          options={TAB_OPTIONS}
          value={tab}
          onChange={(k) => {
            if (isRewardLabTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'bt-calc' ? (
        <>
          <div className="lab-rm__controls">
            <Slider
              label="优选回答分 r_w"
              value={rawChosen}
              min={-3}
              max={4}
              step={0.5}
              valueText={formatSigned(view.displayedChosen, 1)}
              labelWidth="9em"
              onChange={setRawChosen}
            />
            <Slider
              label="劣选回答分 r_l"
              value={rawRejected}
              min={-3}
              max={4}
              step={0.5}
              valueText={formatSigned(view.displayedRejected, 1)}
              labelWidth="9em"
              onChange={setRawRejected}
            />
            <Slider
              label="全体加常数 c"
              value={shift}
              min={-5}
              max={5}
              step={0.5}
              valueText={`${formatSigned(shift, 1, true)}（测试平移不变性）`}
              labelWidth="9em"
              onChange={setShift}
            />
            <ToggleGroup
              aria-label="选择 Llama 2 边际项 m"
              options={MARGIN_OPTIONS}
              value={marginKey}
              onChange={setMarginKey}
            />
          </div>

          <div className="lab-rm__kpis" aria-live="polite">
            <div className="lab-rm__kpi">
              <span className="lab-rm__kpi-label">有效分差 Δr − m</span>
              <b className="lab-rm__kpi-val">{formatSigned(view.effectiveDiff, 2)}</b>
            </div>
            <div className="lab-rm__kpi">
              <span className="lab-rm__kpi-label">预测胜率 σ(Δr − m)</span>
              <b className="lab-rm__kpi-val">{(view.winProb * 100).toFixed(1)}%</b>
            </div>
            <div className="lab-rm__kpi">
              <span className="lab-rm__kpi-label">交叉熵损失 −ln σ</span>
              <b className="lab-rm__kpi-val">{view.loss.toFixed(3)} nats</b>
            </div>
            <div className="lab-rm__kpi">
              <span className="lab-rm__kpi-label">纠错梯度推力（r_w ↑ / r_l ↓）</span>
              <b className="lab-rm__kpi-val">
                +{Math.abs(view.gradChosen).toFixed(3)} / −{Math.abs(view.gradRejected).toFixed(3)}
              </b>
            </div>
          </div>

          <div className="lab-rm__svg-wrap">
            <svg
              className="lab-rm__svg"
              viewBox={`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`}
              role="img"
              aria-label="Bradley-Terry Sigmoid 胜率曲线与当前分差位置"
            >
              <line
                x1={PAD_L}
                y1={yToSvg(0.5)}
                x2={CURVE_WIDTH - PAD_R}
                y2={yToSvg(0.5)}
                className="lab-rm__grid-line"
              />
              <line
                x1={xToSvg(0)}
                y1={PAD_T}
                x2={xToSvg(0)}
                y2={CURVE_HEIGHT - PAD_B}
                className="lab-rm__grid-line"
              />
              <path d={curvePath} className="lab-rm__curve" fill="none" />
              <line
                x1={dotX}
                y1={CURVE_HEIGHT - PAD_B}
                x2={dotX}
                y2={dotY}
                className="lab-rm__drop-line"
              />
              <circle cx={dotX} cy={dotY} r={5.5} className="lab-rm__dot" />
              <text x={PAD_L - 6} y={yToSvg(1) + 4} textAnchor="end" className="lab-rm__axis-text">
                100%
              </text>
              <text
                x={PAD_L - 6}
                y={yToSvg(0.5) + 4}
                textAnchor="end"
                className="lab-rm__axis-text"
              >
                50%
              </text>
              <text x={PAD_L - 6} y={yToSvg(0) + 4} textAnchor="end" className="lab-rm__axis-text">
                0%
              </text>
              <text
                x={xToSvg(-4)}
                y={CURVE_HEIGHT - 8}
                textAnchor="middle"
                className="lab-rm__axis-text"
              >
                −4（判反）
              </text>
              <text
                x={xToSvg(0)}
                y={CURVE_HEIGHT - 8}
                textAnchor="middle"
                className="lab-rm__axis-text"
              >
                0
              </text>
              <text
                x={xToSvg(4)}
                y={CURVE_HEIGHT - 8}
                textAnchor="middle"
                className="lab-rm__axis-text"
              >
                +4（拉开）
              </text>
            </svg>
          </div>

          <p className="lab-rm__note" aria-live="polite">
            {shift !== 0
              ? `现在两条回答同时平移了 ${formatSigned(shift, 1, true)}（变成 ${formatSigned(view.displayedChosen, 1)} 和 ${formatSigned(view.displayedRejected, 1)}），但分差、胜率、损失与梯度一个小数点都没变——奖励模型的绝对分没有跨题标尺意义，真正算数的是同题分差。`
              : view.effectiveDiff < 0
                ? '裁判把好坏看反了！此时胜率跌破 50%，损失陡升且纠错梯度推力逼近 1.0，强力把优选回答往上推、把劣选回答往下压。'
                : '试着拖动“全体加常数 c”验证平移不变性，或切换 Llama 2 边际项 m，观察“显著更好”的样本为何需要拉开更大分差才能让损失归零。'}
          </p>
        </>
      ) : (
        <>
          <div className="lab-rm__train-bar">
            <div className="lab-rm__actions">
              <Button onClick={() => runSteps(1)}>单步更新（+1 步）</Button>
              <Button onClick={() => runSteps(5)}>连跑 5 步</Button>
              <Button onClick={resetTrain}>重置（第 {stepCount} 步）</Button>
            </div>
            <Slider
              label="学习率 η"
              value={lr}
              min={0.2}
              max={1.2}
              step={0.2}
              valueText={lr.toFixed(1)}
              labelWidth="5.5em"
              onChange={setLr}
            />
          </div>

          <div className="lab-rm__pairs" aria-live="polite">
            {pairs.map((pair) => {
              const gap = pair.scoreChosen - pair.scoreRejected;
              return (
                <div
                  key={pair.id}
                  className={`lab-rm__pair ${pair.positiveRate < 1 ? 'lab-rm__pair--noise' : ''}`}
                >
                  <div className="lab-rm__pair-head">
                    <strong>{pair.label}</strong>
                    <span className="lab-rm__pair-loss">损失 {pair.loss.toFixed(3)}</span>
                  </div>
                  <div className="lab-rm__pair-meta">
                    <span>
                      r_w = {formatSigned(pair.scoreChosen, 2)} · r_l ={' '}
                      {formatSigned(pair.scoreRejected, 2)} · 分差 {formatSigned(gap, 2)}
                    </span>
                    <span>胜率 {(pair.winProb * 100).toFixed(1)}%</span>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="lab-rm__note" aria-live="polite">
            {stepCount === 0
              ? '点击“单步更新”或“连跑 5 步”，对比四类样本：全票清晰对稳步拉开、初期判反对强力翻盘、75%/25% 轻微分歧对停在有限分差 ln 3 ≈ 1.10、而 50%/50% 矛盾对始终锁死在 0 分差与损失 ln 2 ≈ 0.693。'
              : `已迭代 ${stepCount} 步：前两组全票样本持续拉大分差，75% 轻微分歧对受制于少数反对票而趋向有限平衡，第 4 组 50/50 矛盾标注净梯度严格抵消，损失被钉死在理论下界 0.693。`}
          </p>

          <div className="lab-rm__paradigms">
            {RM_PARADIGMS.map((item) => (
              <div key={item.name} className="lab-rm__paradigm">
                <strong>{item.name}</strong>
                <span className="lab-rm__paradigm-ex">{item.example}</span>
                <p className="lab-rm__paradigm-text">{item.output}</p>
                <p className="lab-rm__paradigm-sub">{item.tradeoff}</p>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
