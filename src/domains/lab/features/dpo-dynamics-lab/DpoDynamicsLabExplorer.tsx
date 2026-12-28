import { useMemo, useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatSigned } from '../../shared/math/alignment';
import {
  buildDisplacementTrajectory,
  compareLengthNormalization,
  DPO_PRESETS,
  evaluateDpoCalc,
  isDpoLabTab,
  isDpoPresetKey,
  isTrajectoryMode,
  PRESET_OPTIONS,
  TAB_OPTIONS,
  TRAJECTORY_OPTIONS,
  type DpoLabTab,
  type DpoPresetKey,
  type TrajectoryMode,
} from './functions/dpo-dynamics-lab';
import './DpoDynamicsLabExplorer.css';

const SVG_W = 440;
const SVG_H = 165;
const PAD_L = 44;
const PAD_R = 18;
const PAD_T = 16;
const PAD_B = 26;

function stepToX(stepIdx: number): number {
  return PAD_L + (stepIdx / 8) * (SVG_W - PAD_L - PAD_R);
}

function logProbToY(val: number): number {
  // 对数概率区间 [-18.5, -8.5]
  const clamped = Math.max(-18.5, Math.min(-8.5, val));
  return SVG_H - PAD_B - ((clamped + 18.5) / 10) * (SVG_H - PAD_T - PAD_B);
}

/** 8.4 DPO 实验室：隐式奖励、动态错题权重、似然偏移轨迹对照与长度归一化显微镜。 */
export function DpoDynamicsLabExplorer() {
  const [tab, setTab] = useState<DpoLabTab>('dpo-calc');
  const [preset, setPreset] = useState<DpoPresetKey>('displacement');
  const [deltaW, setDeltaW] = useState(DPO_PRESETS.displacement.deltaW);
  const [deltaL, setDeltaL] = useState(DPO_PRESETS.displacement.deltaL);
  const [beta, setBeta] = useState(0.1);
  const [trajMode, setTrajMode] = useState<TrajectoryMode>('plain-dpo');

  const [conciseTokens, setConciseTokens] = useState(30);
  const [verboseTokens, setVerboseTokens] = useState(120);
  const [conciseLift, setConciseLift] = useState(0.08);
  const [verboseLift, setVerboseLift] = useState(0.04);

  const view = evaluateDpoCalc(deltaW, deltaL, beta);
  const lengthCmp = compareLengthNormalization(
    conciseTokens,
    verboseTokens,
    conciseLift,
    verboseLift,
    0.1,
  );

  const { chosenPath, rejectedPath, trajEnd } = useMemo(() => {
    const pts = buildDisplacementTrajectory(trajMode);
    const toPath = (pick: (p: (typeof pts)[number]) => number) =>
      pts
        .map(
          (p, i) =>
            `${i === 0 ? 'M' : 'L'} ${stepToX(p.stepIdx).toFixed(1)} ${logProbToY(pick(p)).toFixed(1)}`,
        )
        .join(' ');
    const last = pts[pts.length - 1];
    return {
      chosenPath: toPath((p) => p.logProbChosen),
      rejectedPath: toPath((p) => p.logProbRejected),
      trajEnd: last ?? { stepIdx: 8, logProbChosen: -10, logProbRejected: -10 },
    };
  }, [trajMode]);

  const applyPreset = (key: DpoPresetKey) => {
    setPreset(key);
    setDeltaW(DPO_PRESETS[key].deltaW);
    setDeltaL(DPO_PRESETS[key].deltaL);
  };

  return (
    <div className="lab-dpo">
      <div className="lab-dpo__tabs">
        <ToggleGroup
          aria-label="切换 DPO 实验视图"
          options={TAB_OPTIONS}
          value={tab}
          onChange={(k) => {
            if (isDpoLabTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'dpo-calc' ? (
        <>
          <div className="lab-dpo__controls">
            <ToggleGroup
              aria-label="选择 DPO 典型情景预设"
              options={PRESET_OPTIONS}
              value={preset}
              onChange={(k) => {
                if (isDpoPresetKey(k)) applyPreset(k);
              }}
            />
            <Slider
              label="优选偏移 Δ_w"
              value={deltaW}
              min={-8}
              max={4}
              step={0.5}
              valueText={`${formatSigned(deltaW, 1, true)}（ln π_θ/π_ref）`}
              labelWidth="8.5em"
              onChange={setDeltaW}
            />
            <Slider
              label="落败偏移 Δ_l"
              value={deltaL}
              min={-8}
              max={4}
              step={0.5}
              valueText={`${formatSigned(deltaL, 1, true)}（ln π_θ/π_ref）`}
              labelWidth="8.5em"
              onChange={setDeltaL}
            />
            <Slider
              label="锚链系数 β"
              value={beta}
              min={0.05}
              max={0.5}
              step={0.05}
              valueText={beta.toFixed(2)}
              labelWidth="8.5em"
              onChange={setBeta}
            />
          </div>

          <div className="lab-dpo__kpis" aria-live="polite">
            <div className="lab-dpo__kpi">
              <span className="lab-dpo__kpi-label">隐式奖励 r̂_w / r̂_l</span>
              <b className="lab-dpo__kpi-val">
                {formatSigned(view.step.implicitRewardChosen, 2)} /{' '}
                {formatSigned(view.step.implicitRewardRejected, 2)}
              </b>
            </div>
            <div className="lab-dpo__kpi">
              <span className="lab-dpo__kpi-label">隐式分差与 DPO 损失</span>
              <b className="lab-dpo__kpi-val">
                分差 {formatSigned(view.step.rewardMargin, 2)} · 损失 {view.step.loss.toFixed(3)}
              </b>
            </div>
            <div className="lab-dpo__kpi">
              <span className="lab-dpo__kpi-label">动态错题权重 σ(r̂_l − r̂_w)</span>
              <b className="lab-dpo__kpi-val">{(view.step.gradientWeight * 100).toFixed(1)}%</b>
            </div>
          </div>

          <p
            className={`lab-dpo__note ${view.isBothDropping ? 'lab-dpo__note--warn' : ''}`}
            aria-live="polite"
          >
            {view.statusMessage}
          </p>

          <section className="lab-dpo__traj">
            <div className="lab-dpo__traj-head">
              <strong>8 步训练轨迹对照：标准 DPO vs. Llama 3 补丁（+0.2×NLL）</strong>
              <ToggleGroup
                aria-label="切换轨迹模拟策略"
                options={TRAJECTORY_OPTIONS}
                value={trajMode}
                onChange={(k) => {
                  if (isTrajectoryMode(k)) setTrajMode(k);
                }}
              />
            </div>

            <div className="lab-dpo__svg-wrap">
              <svg
                className="lab-dpo__svg"
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                role="img"
                aria-label="优选与落败回答在 DPO 训练中的对数概率变化轨迹"
              >
                <line
                  x1={PAD_L}
                  y1={logProbToY(-10)}
                  x2={SVG_W - PAD_R}
                  y2={logProbToY(-10)}
                  className="lab-dpo__grid"
                />
                <path d={chosenPath} className="lab-dpo__line-w" fill="none" />
                <path d={rejectedPath} className="lab-dpo__line-l" fill="none" />
                <text x={SVG_W - PAD_R} y={PAD_T + 8} textAnchor="end" className="lab-dpo__axis">
                  实线：优选 y_w ｜ 虚线：落败 y_l
                </text>
                <text
                  x={PAD_L - 6}
                  y={logProbToY(-9) + 4}
                  textAnchor="end"
                  className="lab-dpo__axis"
                >
                  −9
                </text>
                <text
                  x={PAD_L - 6}
                  y={logProbToY(-14) + 4}
                  textAnchor="end"
                  className="lab-dpo__axis"
                >
                  −14
                </text>
                <text
                  x={PAD_L - 6}
                  y={logProbToY(-18) + 4}
                  textAnchor="end"
                  className="lab-dpo__axis"
                >
                  −18
                </text>
                <text x={stepToX(0)} y={SVG_H - 6} textAnchor="middle" className="lab-dpo__axis">
                  第 0 步
                </text>
                <text x={stepToX(4)} y={SVG_H - 6} textAnchor="middle" className="lab-dpo__axis">
                  第 4 步
                </text>
                <text x={stepToX(8)} y={SVG_H - 6} textAnchor="middle" className="lab-dpo__axis">
                  第 8 步
                </text>
              </svg>
            </div>
            <p className="lab-dpo__traj-meta" aria-live="polite">
              第 8 步终点：优选 ln π_θ(y_w) = {formatSigned(trajEnd.logProbChosen, 2)}（实线）· 落败
              ln π_θ(y_l) = {formatSigned(trajEnd.logProbRejected, 2)}（虚线）。
              {trajMode === 'plain-dpo'
                ? '两条曲线都在向下滑，省出的概率质量会漏向意想不到的其他回答。'
                : '叠加 0.2 倍优选 NLL 损失后，好回答概率稳步托高，坏回答被干净压下。'}
              （注：下方 8 步示意轨迹独立演示高相似对的典型机理，不随上方单步滑块变动。）
            </p>
          </section>
        </>
      ) : (
        <>
          <div className="lab-dpo__controls">
            <Slider
              label="精炼版词元数"
              value={conciseTokens}
              min={20}
              max={120}
              step={10}
              valueText={`${conciseTokens} 词元`}
              labelWidth="8.5em"
              onChange={setConciseTokens}
            />
            <Slider
              label="精炼版每词提升"
              value={conciseLift}
              min={0.02}
              max={0.14}
              step={0.01}
              valueText={`+${conciseLift.toFixed(2)} / 词元`}
              labelWidth="8.5em"
              onChange={setConciseLift}
            />
            <Slider
              label="啰嗦版词元数"
              value={verboseTokens}
              min={20}
              max={200}
              step={10}
              valueText={`${verboseTokens} 词元`}
              labelWidth="8.5em"
              onChange={setVerboseTokens}
            />
            <Slider
              label="啰嗦版每词提升"
              value={verboseLift}
              min={0.02}
              max={0.14}
              step={0.01}
              valueText={`+${verboseLift.toFixed(2)} / 词元`}
              labelWidth="8.5em"
              onChange={setVerboseLift}
            />
          </div>

          <div className="lab-dpo__cmp" aria-live="polite">
            <article className="lab-dpo__cmp-card">
              <header className="lab-dpo__cmp-head">
                <strong>标准求和式 DPO（按总和计分）</strong>
                <span
                  className={`lab-dpo__pill ${lengthCmp.sumWinner === 'verbose' ? 'lab-dpo__pill--warn' : 'lab-dpo__pill--ok'}`}
                >
                  {lengthCmp.sumWinner === 'verbose' ? '啰嗦版凭长度反超' : '精炼版胜出'}
                </span>
              </header>
              <p className="lab-dpo__cmp-val">
                精炼版：+{lengthCmp.sumDpoConcise.toFixed(2)} vs. 啰嗦版：+
                {lengthCmp.sumDpoVerbose.toFixed(2)}
              </p>
              <p className="lab-dpo__cmp-sub">
                把整句所有词元的对数比直接累加，篇幅越长，微弱的每词提升被成倍放大。
              </p>
            </article>

            <article className="lab-dpo__cmp-card">
              <header className="lab-dpo__cmp-head">
                <strong>长度归一化 DPO（Tülu 3 思路，β = 0.1）</strong>
                <span
                  className={`lab-dpo__pill ${lengthCmp.normWinner === 'concise' ? 'lab-dpo__pill--ok' : 'lab-dpo__pill--warn'}`}
                >
                  {lengthCmp.normWinner === 'concise' ? '精炼高质量版胜出' : '啰嗦版每词更高'}
                </span>
              </header>
              <p className="lab-dpo__cmp-val">
                精炼版：+{lengthCmp.normConcise.toFixed(3)} / 词元 vs. 啰嗦版：+
                {lengthCmp.normVerbose.toFixed(3)} / 词元
              </p>
              <p className="lab-dpo__cmp-sub">
                除以词元长度 |y| 比较“每词平均隐式奖励”，剥离凑字数红利；SimPO
                在此基础上更进一步，彻底省去参考模型 π_ref，直接比较平均对数概率并减去目标边际 γ。
              </p>
            </article>
          </div>
        </>
      )}
    </div>
  );
}
