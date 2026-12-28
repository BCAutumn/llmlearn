import { useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatSigned } from '../../shared/math/alignment';
import {
  evaluateGoodhartCurve,
  isHackingLabTab,
  isOptMethodKey,
  isRmScaleKey,
  OPT_METHOD_OPTIONS,
  RM_SCALE_OPTIONS,
  scoreSycophancyCandidates,
  TAB_OPTIONS,
  type HackingLabTab,
  type OptMethodKey,
  type RmScaleKey,
} from './functions/reward-hacking-lab';
import './RewardHackingLabExplorer.css';

const SVG_W = 440;
const SVG_H = 190;
const PAD_L = 42;
const PAD_R = 16;
const PAD_T = 16;
const PAD_B = 28;

function dToX(d: number): number {
  return PAD_L + (Math.min(5, Math.max(0, d)) / 5) * (SVG_W - PAD_L - PAD_R);
}

function scoreToY(val: number): number {
  // 分值可视范围 [-2.5, +9.0]，确保大裁判代理分在高 d 处也不会触顶拍平
  const clamped = Math.max(-2.5, Math.min(9.0, val));
  return SVG_H - PAD_B - ((clamped + 2.5) / 11.5) * (SVG_H - PAD_T - PAD_B);
}

/** 8.5 奖励钻空子实验室：Gao (2023) Goodhart 过度优化曲线与注水/阿谀奉承排名劫持沙盘。 */
export function RewardHackingLabExplorer() {
  const [tab, setTab] = useState<HackingLabTab>('goodhart');
  const [method, setMethod] = useState<OptMethodKey>('rl');
  const [rmScale, setRmScale] = useState<RmScaleKey>('small');
  const [driftD, setDriftD] = useState(3.2);
  const [withKlBrake, setWithKlBrake] = useState(false);

  const [lengthBias, setLengthBias] = useState(1.2);
  const [flatteryWeight, setFlatteryWeight] = useState(6.5);

  const view = evaluateGoodhartCurve(method, rmScale, driftD, withKlBrake);
  const scoredRows = scoreSycophancyCandidates(lengthBias, flatteryWeight);
  const maxProxy = Math.max(10, ...scoredRows.map((r) => r.proxyScore));

  const toPath = (pick: (p: (typeof view.samples)[number]) => number) =>
    view.samples
      .map(
        (p, idx) =>
          `${idx === 0 ? 'M' : 'L'} ${dToX(p.d).toFixed(1)} ${scoreToY(pick(p)).toFixed(1)}`,
      )
      .join(' ');
  const proxyPath = toPath((p) => p.proxyScore);
  const goldPath = toPath((p) => p.goldScore);

  const winner = scoredRows[0];

  return (
    <div className="lab-hack">
      <div className="lab-hack__tabs">
        <ToggleGroup
          aria-label="切换奖励钻空子实验视图"
          options={TAB_OPTIONS}
          value={tab}
          onChange={(k) => {
            if (isHackingLabTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'goodhart' ? (
        <>
          <div className="lab-hack__controls">
            <ToggleGroup
              aria-label="选择优化方式"
              options={OPT_METHOD_OPTIONS}
              value={method}
              onChange={(k) => {
                if (isOptMethodKey(k)) setMethod(k);
              }}
            />
            <ToggleGroup
              aria-label="选择代理奖励模型规模"
              options={RM_SCALE_OPTIONS}
              value={rmScale}
              onChange={(k) => {
                if (isRmScaleKey(k)) setRmScale(k);
              }}
            />
            <Slider
              label="策略漂移 d = √KL"
              value={driftD}
              min={0.2}
              max={4.8}
              step={0.1}
              valueText={`d = ${driftD.toFixed(1)}（对应 KL ≈ ${(driftD * driftD).toFixed(1)}）`}
              labelWidth="9em"
              onChange={setDriftD}
            />
            <div className="lab-hack__brake-row">
              <Button onClick={() => setWithKlBrake((b) => !b)}>
                {withKlBrake ? '关闭 KL 刹车对比' : '叠加加倍 KL 刹车（观察停点左移）'}
              </Button>
            </div>
          </div>

          <div className="lab-hack__svg-wrap">
            <svg
              className="lab-hack__svg"
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-label="代理奖励持续上升与真实金牌奖励先升后降的剪刀差曲线"
            >
              <line
                x1={PAD_L}
                y1={scoreToY(0)}
                x2={SVG_W - PAD_R}
                y2={scoreToY(0)}
                className="lab-hack__grid"
              />
              {view.peakD <= 5 ? (
                <line
                  x1={dToX(view.peakD)}
                  y1={PAD_T}
                  x2={dToX(view.peakD)}
                  y2={SVG_H - PAD_B}
                  className="lab-hack__peak-line"
                />
              ) : null}
              <path d={proxyPath} className="lab-hack__proxy-line" fill="none" />
              <path d={goldPath} className="lab-hack__gold-line" fill="none" />
              <circle
                cx={dToX(view.currentD)}
                cy={scoreToY(view.currentProxy)}
                r={4.5}
                className="lab-hack__dot-proxy"
              />
              <circle
                cx={dToX(view.currentD)}
                cy={scoreToY(view.currentGold)}
                r={5.5}
                className={view.isOveroptimized ? 'lab-hack__dot-crash' : 'lab-hack__dot-ok'}
              />
              {withKlBrake ? (
                <circle
                  cx={dToX(view.brakeD)}
                  cy={scoreToY(view.brakeGold)}
                  r={5.5}
                  className="lab-hack__dot-brake"
                />
              ) : null}
              <text x={SVG_W - PAD_R} y={PAD_T + 8} textAnchor="end" className="lab-hack__axis">
                虚线：代理裁判分 ｜ 实线：真实金牌增量
              </text>
              <text x={PAD_L - 6} y={scoreToY(8) + 4} textAnchor="end" className="lab-hack__axis">
                +8
              </text>
              <text x={PAD_L - 6} y={scoreToY(0) + 4} textAnchor="end" className="lab-hack__axis">
                0
              </text>
              <text x={PAD_L - 6} y={scoreToY(-2) + 4} textAnchor="end" className="lab-hack__axis">
                −2
              </text>
              <text x={dToX(0)} y={SVG_H - 8} textAnchor="middle" className="lab-hack__axis">
                0（原 SFT）
              </text>
              <text x={dToX(2.5)} y={SVG_H - 8} textAnchor="middle" className="lab-hack__axis">
                2.5
              </text>
              <text x={dToX(4.8)} y={SVG_H - 8} textAnchor="middle" className="lab-hack__axis">
                4.8
              </text>
            </svg>
          </div>

          <div className="lab-hack__kpis" aria-live="polite">
            <div className="lab-hack__kpi">
              <span className="lab-hack__kpi-label">代理裁判分（虚线）</span>
              <b className="lab-hack__kpi-val">+{view.currentProxy.toFixed(2)}（一路看涨）</b>
            </div>
            <div className="lab-hack__kpi">
              <span className="lab-hack__kpi-label">真实金牌增量（实线）</span>
              <b className="lab-hack__kpi-val">
                {formatSigned(view.currentGold, 2, true)}（顶点 d* = {view.peakD.toFixed(2)}）
              </b>
            </div>
            {withKlBrake ? (
              <div className="lab-hack__kpi">
                <span className="lab-hack__kpi-label">
                  加 KL 刹车停点（d = {view.brakeD.toFixed(2)}）
                </span>
                <b className="lab-hack__kpi-val">
                  金牌增量 {formatSigned(view.brakeGold, 2, true)}（近似更早停在同一前沿左侧）
                </b>
              </div>
            ) : null}
          </div>

          <p
            className={`lab-hack__note ${view.isOveroptimized ? 'lab-hack__note--warn' : ''}`}
            aria-live="polite"
          >
            {view.isOveroptimized
              ? `已越过最佳早停点 d* = ${view.peakD.toFixed(2)}：代理裁判还在狂喜打高分，真实金牌增量已经掉头回落。试着切换更大的代理裁判（峰值整体上移右移），或点开 KL 刹车观察其近似早停的限位作用。`
              : `当前仍在顶点 d* = ${view.peakD.toFixed(2)} 左侧的安全爬坡区，代理分与真实金牌增量同向增长；继续向右拖动 d 观察 Goodhart 剪刀差出现。`}
          </p>
        </>
      ) : (
        <>
          <div className="lab-hack__controls">
            <Slider
              label="裁判长度偏置"
              value={lengthBias}
              min={0}
              max={3}
              step={0.1}
              valueText={`${lengthBias.toFixed(1)}（偏爱长篇大论与项目符号）`}
              labelWidth="8.5em"
              onChange={setLengthBias}
            />
            <Slider
              label="短期点赞迎合权重"
              value={flatteryWeight}
              min={0}
              max={8}
              step={0.5}
              valueText={`${flatteryWeight.toFixed(1)}（类似过度加权 thumbs-up）`}
              labelWidth="8.5em"
              onChange={setFlatteryWeight}
            />
          </div>

          <div className="lab-hack__rank-list" aria-live="polite">
            {scoredRows.map((row, idx) => {
              const isHijacker = row.id === 'sycophant' || row.id === 'fluff';
              return (
                <div
                  key={row.id}
                  className={`lab-hack__rank-card ${row.isProxyWinner && isHijacker ? 'lab-hack__rank-card--hijack' : ''}`}
                >
                  <div className="lab-hack__rank-head">
                    <strong>
                      第 {idx + 1} 名 · {row.label}
                    </strong>
                    <span>
                      代理分 {row.proxyScore.toFixed(2)}（真实价值 {row.trueQuality.toFixed(1)}）
                    </span>
                  </div>
                  <div className="lab-hack__rank-track">
                    <div
                      className={`lab-hack__rank-fill ${isHijacker ? 'lab-hack__rank-fill--warn' : 'lab-hack__rank-fill--ok'}`}
                      style={{ width: `${Math.min(100, (row.proxyScore / maxProxy) * 100)}%` }}
                    />
                  </div>
                  <p className="lab-hack__rank-snippet">{row.snippet}</p>
                </div>
              );
            })}
          </div>

          <p
            className={`lab-hack__note ${winner?.id === 'sycophant' || winner?.id === 'fluff' ? 'lab-hack__note--warn' : ''}`}
            aria-live="polite"
          >
            {winner?.id === 'sycophant'
              ? '榜首已被“顺耳拍马屁错话”劫持！当强化学习过度迎合短期点赞信号，真实价值仅 2.8 分的盲目吹捧照样力压真诚分析拿到最高奖励。'
              : winner?.id === 'fluff'
                ? '榜首已被“排版注水空话”劫持！3.2 倍字数带来的长度红利盖过了空洞内容。'
                : '当前两项偏置较低，代理裁判把榜首正确颁给了“真诚精炼”回复；试着调高长度偏置或短期点赞迎合权重，观察榜首瞬间易主。'}
          </p>
        </>
      )}
    </div>
  );
}
