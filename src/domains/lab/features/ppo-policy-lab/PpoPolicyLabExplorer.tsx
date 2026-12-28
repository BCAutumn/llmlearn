import { useMemo, useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatSigned } from '../../shared/math/alignment';
import {
  ADVANTAGE_SIGN_OPTIONS,
  BASELINE_OPTIONS,
  buildPpoCurvePoints,
  evaluateBaselineUpdates,
  evaluatePpoSnapshot,
  getVramBills,
  isAdvantageSignKey,
  isBaselineMode,
  isModelScaleKey,
  isPpoLabTab,
  isRmSizeMode,
  MODEL_SCALE_OPTIONS,
  RM_SIZE_OPTIONS,
  TAB_OPTIONS,
  type AdvantageSignKey,
  type BaselineMode,
  type ModelScaleKey,
  type PpoLabTab,
  type RmSizeMode,
} from './functions/ppo-policy-lab';
import './PpoPolicyLabExplorer.css';

const SVG_W = 440;
const SVG_H = 180;
const PAD_L = 44;
const PAD_R = 16;
const PAD_T = 16;
const PAD_B = 28;

function ratioToX(r: number): number {
  return PAD_L + ((r - 0.4) / 1.4) * (SVG_W - PAD_L - PAD_R);
}

function objToY(val: number): number {
  // 目标值域 [-4.0, +4.0]
  const clamped = Math.max(-4, Math.min(4, val));
  return SVG_H - PAD_B - ((clamped + 4) / 8) * (SVG_H - PAD_T - PAD_B);
}

/** 8.3 零基础 RLHF 与 PPO 实验室：基线优势反例、PPO 裁切曲面与 KL 锚链、四模型显存账单。 */
export function PpoPolicyLabExplorer() {
  const [tab, setTab] = useState<PpoLabTab>('advantage-clip');
  const [baselineMode, setBaselineMode] = useState<BaselineMode>('raw');
  const [advSign, setAdvSign] = useState<AdvantageSignKey>('pos');
  const [ratio, setRatio] = useState(1.35);
  const [epsilon, setEpsilon] = useState(0.2);
  const [klBeta, setKlBeta] = useState(0.02);

  const [scale, setScale] = useState<ModelScaleKey>('7B');
  const [rmMode, setRmMode] = useState<RmSizeMode>('same');

  const advantage = advSign === 'pos' ? 2.0 : -2.0;
  const baselineRows = evaluateBaselineUpdates(baselineMode);
  const snapshot = evaluatePpoSnapshot(ratio, advantage, epsilon, klBeta);

  const { unclippedPath, clippedPath } = useMemo(() => {
    const pts = buildPpoCurvePoints(advantage, epsilon);
    const toPath = (pick: (p: (typeof pts)[number]) => number) =>
      pts
        .map(
          (p, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${ratioToX(p.ratio).toFixed(1)} ${objToY(pick(p)).toFixed(1)}`,
        )
        .join(' ');
    return {
      unclippedPath: toPath((p) => p.unclipped),
      clippedPath: toPath((p) => p.clippedObj),
    };
  }, [advantage, epsilon]);

  const vramBills = getVramBills(scale, rmMode);
  const maxGiB = vramBills[0]?.totalGiB ?? 1;

  return (
    <div className="lab-ppo">
      <div className="lab-ppo__tabs">
        <ToggleGroup
          aria-label="切换 RLHF 与 PPO 实验视图"
          options={TAB_OPTIONS}
          value={tab}
          onChange={(k) => {
            if (isPpoLabTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'advantage-clip' ? (
        <>
          <section className="lab-ppo__block">
            <h4 className="lab-ppo__subhead">第一步：为什么必须减掉基线（全正分反例）？</h4>
            <ToggleGroup
              aria-label="选择基线计算方式"
              options={BASELINE_OPTIONS}
              value={baselineMode}
              onChange={(k) => {
                if (isBaselineMode(k)) setBaselineMode(k);
              }}
            />
            <div className="lab-ppo__rows" aria-live="polite">
              {baselineRows.map((row) => (
                <div key={row.id} className="lab-ppo__row">
                  <span className="lab-ppo__row-title">{row.label}</span>
                  <span className="lab-ppo__row-raw">裁判分 +{row.rawReward}</span>
                  <span className={`lab-ppo__dir lab-ppo__dir--${row.direction}`}>
                    权重 {formatSigned(row.weight, 1, true)} ·{' '}
                    {row.direction === 'up'
                      ? '↑ 推高概率'
                      : row.direction === 'down'
                        ? '↓ 压低概率'
                        : '— 保持不变'}
                  </span>
                </div>
              ))}
            </div>
            <p className="lab-ppo__note" aria-live="polite">
              {baselineMode === 'raw'
                ? '注意看回答 3：它明明是三个里最差的吹捧回复，但因为裁判分 +3 仍是正数，不减基线就会连它也一起推高概率！'
                : baselineMode === 'mean'
                  ? '减去三者平均分 V = 6 后，优势变成 +3、0、−3：好回答上拉、平庸回答不动、差回答终于被明确往下压！'
                  : 'RLOO 用“其余 k−1 个回答的均分”作为每条回答的无偏基线（数值上等于均值中心化的 k/(k−1) = 3/2 倍，关键是剔除了自身得分带来的相关性偏差），无需额外训练 Critic 同样把回答 3 压成负优势 −4.5。'}
            </p>
          </section>

          <section className="lab-ppo__block">
            <h4 className="lab-ppo__subhead">第二步：PPO 裁切限速器与 KL 散度锚链</h4>
            <ToggleGroup
              aria-label="切换优势正负方向"
              options={ADVANTAGE_SIGN_OPTIONS}
              value={advSign}
              onChange={(k) => {
                if (isAdvantageSignKey(k)) setAdvSign(k);
              }}
            />
            <div className="lab-ppo__sliders">
              <Slider
                label="新旧概率比 r_t"
                value={ratio}
                min={0.4}
                max={1.8}
                step={0.05}
                valueText={`${ratio.toFixed(2)}（新策略相对旧策略倍率）`}
                labelWidth="8.5em"
                onChange={setRatio}
              />
              <Slider
                label="裁切阈值 ε"
                value={epsilon}
                min={0.1}
                max={0.3}
                step={0.05}
                valueText={`±${epsilon.toFixed(2)}（安全带 [${(1 - epsilon).toFixed(2)}, ${(1 + epsilon).toFixed(2)}]）`}
                labelWidth="8.5em"
                onChange={setEpsilon}
              />
              <Slider
                label="KL 系数 β"
                value={klBeta}
                min={0}
                max={0.2}
                step={0.01}
                valueText={`${klBeta.toFixed(2)}（InstructGPT 默认 0.02）`}
                labelWidth="8.5em"
                onChange={setKlBeta}
              />
            </div>

            <div className="lab-ppo__svg-wrap">
              <svg
                className="lab-ppo__svg"
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                role="img"
                aria-label="PPO 裁切目标函数随概率比变化的曲线"
              >
                <rect
                  x={ratioToX(1 - epsilon)}
                  y={PAD_T}
                  width={ratioToX(1 + epsilon) - ratioToX(1 - epsilon)}
                  height={SVG_H - PAD_T - PAD_B}
                  className="lab-ppo__safe-band"
                />
                <line
                  x1={PAD_L}
                  y1={objToY(0)}
                  x2={SVG_W - PAD_R}
                  y2={objToY(0)}
                  className="lab-ppo__grid"
                />
                <line
                  x1={ratioToX(1)}
                  y1={PAD_T}
                  x2={ratioToX(1)}
                  y2={SVG_H - PAD_B}
                  className="lab-ppo__grid"
                />
                <path d={unclippedPath} className="lab-ppo__unclipped" fill="none" />
                <path d={clippedPath} className="lab-ppo__clipped" fill="none" />
                <circle
                  cx={ratioToX(ratio)}
                  cy={objToY(snapshot.clip.objective)}
                  r={5.5}
                  className={snapshot.clip.isClipped ? 'lab-ppo__dot--clip' : 'lab-ppo__dot--ok'}
                />
                <text x={PAD_L - 6} y={objToY(4) + 4} textAnchor="end" className="lab-ppo__axis">
                  +4
                </text>
                <text x={PAD_L - 6} y={objToY(0) + 4} textAnchor="end" className="lab-ppo__axis">
                  0
                </text>
                <text x={PAD_L - 6} y={objToY(-4) + 4} textAnchor="end" className="lab-ppo__axis">
                  −4
                </text>
                <text x={ratioToX(0.5)} y={SVG_H - 8} textAnchor="middle" className="lab-ppo__axis">
                  0.5
                </text>
                <text x={ratioToX(1.0)} y={SVG_H - 8} textAnchor="middle" className="lab-ppo__axis">
                  1.0（原策略）
                </text>
                <text x={ratioToX(1.6)} y={SVG_H - 8} textAnchor="middle" className="lab-ppo__axis">
                  1.6
                </text>
              </svg>
            </div>

            <div className="lab-ppo__kpis" aria-live="polite">
              <div className="lab-ppo__kpi">
                <span className="lab-ppo__kpi-label">裁切状态与有效斜率</span>
                <b className="lab-ppo__kpi-val">
                  {snapshot.clip.isClipped
                    ? '已进平顶区（斜率 = 0，停止再推）'
                    : `正常更新（斜率 = ${formatSigned(snapshot.clip.effectiveSlope, 1, true)}）`}
                </b>
              </div>
              <div className="lab-ppo__kpi">
                <span className="lab-ppo__kpi-label">示意综合奖励 r_RM − β·KL</span>
                <b className="lab-ppo__kpi-val">
                  {snapshot.rmReward.toFixed(2)} − {snapshot.klPenalty.toFixed(2)} ={' '}
                  {formatSigned(snapshot.totalReward, 2)}
                </b>
              </div>
            </div>
            <p className="lab-ppo__note">
              注意区分两把尺子：PPO 裁切盯的是相对上一批次采样策略 π_old 的单步概率比 r_t；KL
              锚链盯的是相对初始冻结 SFT 参考模型 π_ref
              的累计分布漂移（此处用单步漂移量级作同屏示意）。
            </p>
          </section>
        </>
      ) : (
        <>
          <div className="lab-ppo__controls">
            <ToggleGroup
              aria-label="切换模型参数规模"
              options={MODEL_SCALE_OPTIONS}
              value={scale}
              onChange={(k) => {
                if (isModelScaleKey(k)) setScale(k);
              }}
            />
            <ToggleGroup
              aria-label="切换奖励模型尺寸配置"
              options={RM_SIZE_OPTIONS}
              value={rmMode}
              onChange={(k) => {
                if (isRmSizeMode(k)) setRmMode(k);
              }}
            />
          </div>

          <div className="lab-ppo__bills" aria-live="polite">
            {vramBills.map((bill) => (
              <div key={bill.key} className="lab-ppo__bill">
                <div className="lab-ppo__bill-head">
                  <strong>{bill.label}</strong>
                  <span>
                    {bill.totalGiB.toFixed(1)} GiB（{bill.bytesPerParam.toFixed(1)} 字节/参数 · 至少{' '}
                    {bill.minH100Cards} 张 80 GiB 卡）
                  </span>
                </div>
                <div className="lab-ppo__bill-track">
                  {bill.components.map((comp) => (
                    <span
                      key={comp.role}
                      className={`lab-ppo__seg ${comp.trainable ? 'lab-ppo__seg--train' : 'lab-ppo__seg--frozen'}`}
                      style={{ width: `${(comp.gib / maxGiB) * 100}%` }}
                      title={`${comp.role}: ${comp.gib.toFixed(1)} GiB`}
                    />
                  ))}
                </div>
                <div className="lab-ppo__bill-parts">
                  {bill.components.map((comp) => (
                    <span key={comp.role} className="lab-ppo__part">
                      {comp.role}：{comp.gib.toFixed(1)} GiB
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <p className="lab-ppo__note">
            口径与第 5.5 节一致：可训练模型按标准混合精度 AdamW 计 16 字节/参数，冻结推理模型按 BF16
            计 2 字节/参数（尚未计入动态激活与采样 KV 缓存）。在 InstructGPT（Ouyang 等，2022）中，
            Critic 直接从 6B 奖励模型初始化，因此 6B 配置可同步把 Critic 与 RM 压低；而 RLOO / GRPO
            则彻底砍掉 Critic，直接省去近一半静态显存。
          </p>
        </>
      )}
    </div>
  );
}
