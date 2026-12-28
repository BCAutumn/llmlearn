import { useId, useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  ADAMW_PRESETS,
  buildOriginalWsdBranch,
  buildSchedulePlot,
  evaluateClip,
  GRADIENT_PRESETS,
  HORIZON_CHOICES,
  isOptLabTab,
  OPT_LAB_TABS,
  simulateAdamWVsL2,
  type OptLabTab,
} from './functions/lr-schedule-and-clip';
import './LrScheduleAndClipLabExplorer.css';

const SVG_W = 300;
const SVG_H = 260;
const PAD_L = 34;
const PAD_B = 28;
const PAD_T = 16;
const PAD_R = 16;
const MAX_COORD = 5.2;

function toSvgX(x: number): number {
  return PAD_L + (x / MAX_COORD) * (SVG_W - PAD_L - PAD_R);
}

function toSvgY(y: number): number {
  return SVG_H - PAD_B - (y / MAX_COORD) * (SVG_H - PAD_T - PAD_B);
}

/** 5.9 学习率调度（余弦 vs. WSD 主干分叉续训）与 2D 梯度裁剪几何对比交互实验。 */
export function LrScheduleAndClipLabExplorer() {
  const [tab, setTab] = useState<OptLabTab>('schedule');
  const [horizonKey, setHorizonKey] = useState<string>('1.5');
  const [wsdDecayPct, setWsdDecayPct] = useState<number>(15);

  const [presetKey, setPresetKey] = useState<string>('3-4');
  const [gx, setGx] = useState<number>(3.0);
  const [gy, setGy] = useState<number>(4.0);
  const [threshold, setThreshold] = useState<number>(1.0);

  const [adamPresetKey, setAdamPresetKey] = useState<string>('zero-task');
  const [decayLambda, setDecayLambda] = useState<number>(0.1);
  const [adamLr, setAdamLr] = useState<number>(0.01);
  const [taskGradAmp, setTaskGradAmp] = useState<number>(0);
  const arrowBase = useId();

  const horizon = horizonKey === '1.5' ? 1.5 : 1.0;
  const schedulePts = buildSchedulePlot(horizon, wsdDecayPct);
  const wsdSeries = schedulePts.map((pt) => ({ x: pt.progress * 100, y: pt.wsd }));
  const cosSeries = schedulePts.map((pt) => ({ x: pt.progress * 100, y: pt.cosine }));
  const origBranchPts = buildOriginalWsdBranch(wsdDecayPct).map((pt) => ({
    x: pt.progress * 100,
    y: pt.lr,
  }));
  const origForkPct = 100 - wsdDecayPct;
  const decayStartPct = Math.round(horizon * (100 - wsdDecayPct));
  const ptAt100 = schedulePts.reduce((best, pt) =>
    Math.abs(pt.progress - 1.0) < Math.abs(best.progress - 1.0) ? pt : best,
  );

  const clip = evaluateClip(gx, gy, threshold);
  const ox = toSvgX(0);
  const oy = toSvgY(0);
  const radiusX = toSvgX(clip.threshold) - ox;
  const radiusY = oy - toSvgY(clip.threshold);

  const applyPreset = (key: string) => {
    const found = GRADIENT_PRESETS.find((p) => p.key === key);
    if (!found) return;
    setPresetKey(found.key);
    setGx(found.gx);
    setGy(found.gy);
    setThreshold(found.threshold);
  };

  const applyAdamPreset = (key: string) => {
    const found = ADAMW_PRESETS.find((p) => p.key === key);
    if (!found) return;
    setAdamPresetKey(found.key);
    setAdamLr(found.lr);
    setDecayLambda(found.decayLambda);
    setTaskGradAmp(found.taskGradAmp);
  };

  const adamSim = simulateAdamWVsL2(adamLr, decayLambda, taskGradAmp);
  const l2Pts = adamSim.points.map((p) => ({ x: p.step, y: p.adamL2 }));
  const adamWPts = adamSim.points.map((p) => ({ x: p.step, y: p.adamW }));
  const adamYMin = Math.max(
    0,
    Math.floor((Math.min(adamSim.finalL2, adamSim.finalAdamW, adamSim.finalTarget) - 0.04) * 20) /
      20,
  );
  const adamYMax = Math.min(1.06, Math.ceil((Math.max(1.0, adamSim.finalL2) + 0.03) * 20) / 20);

  return (
    <div className="lab-lrc">
      <ToggleGroup
        aria-label="切换优化调度实验视图"
        options={OPT_LAB_TABS}
        value={tab}
        onChange={(key) => {
          if (isOptLabTab(key)) setTab(key);
        }}
      />

      {tab === 'schedule' ? (
        <>
          <div className="lab-lrc__controls">
            <ToggleGroup
              aria-label="选择训练预算是否临时追加"
              options={HORIZON_CHOICES}
              value={horizonKey}
              onChange={setHorizonKey}
            />
            <Slider
              label="WSD 退火占比"
              labelWidth="7.4em"
              min={10}
              max={30}
              step={5}
              value={wsdDecayPct}
              valueText={`最后 ${wsdDecayPct}%`}
              onChange={setWsdDecayPct}
            />
          </div>

          <div className="lab-lrc__kpis" aria-live="polite">
            <div className="lab-lrc__kpi">
              <span className="lab-lrc__kpi-label">当前总训练进度</span>
              <b className="lab-lrc__kpi-val">{Math.round(horizon * 100)}%（原计划 = 100%）</b>
            </div>
            <div className="lab-lrc__kpi">
              <span className="lab-lrc__kpi-label">WSD 恒定主干巡航</span>
              <b className="lab-lrc__kpi-val">5% – {decayStartPct}%</b>
            </div>
            <div className="lab-lrc__kpi">
              <span className="lab-lrc__kpi-label">100% 处余弦 vs. WSD 主干</span>
              <b className="lab-lrc__kpi-val">
                {ptAt100.cosine.toFixed(2)} η_max vs. {ptAt100.wsd.toFixed(2)} η_max
              </b>
            </div>
          </div>

          <LinePlot
            aria-label="WSD 主干分叉退火与固定周期余弦衰减曲线对比"
            height={225}
            marginLeft={48}
            x={{
              domain: [0, horizon * 100],
              ticks: horizon > 1 ? [0, 50, 100, 150] : [0, 25, 50, 75, 100],
              format: (v) => `${v}%`,
              label: '训练进度（相对原计划）',
            }}
            y={{
              domain: [0, 1.14],
              ticks: [0, 0.5, 1.0],
              format: (v) => `${v.toFixed(1)}×`,
              label: '相对峰值学习率',
            }}
            series={[
              {
                key: 'wsd',
                variant: 'main',
                points: wsdSeries,
                label: {
                  text: horizon > 1 ? 'WSD 主干 → 150% 分叉' : 'WSD（恒定巡航 + 退火）',
                  at: wsdSeries[45] ?? { x: 45, y: 1.0 },
                  placement: 'above',
                },
              },
              ...(horizon > 1
                ? [
                    {
                      key: 'wsd-orig-branch',
                      variant: 'reference' as const,
                      points: origBranchPts,
                      label: {
                        text: `原 100% 分叉（从 ${origForkPct}% 存盘分出）`,
                        at: origBranchPts[Math.floor(origBranchPts.length / 2)] ?? {
                          x: 92,
                          y: 0.5,
                        },
                        placement: 'right' as const,
                      },
                    },
                  ]
                : []),
              {
                key: 'cosine',
                variant: 'reference',
                points: cosSeries,
                label: {
                  text: '余弦（锁死 100%）',
                  at: cosSeries[40] ?? { x: 40, y: 0.5 },
                  placement: 'below',
                },
              },
            ]}
            markers={
              horizon > 1
                ? [
                    {
                      key: 'fork-100',
                      point: { x: origForkPct, y: 1.0 },
                      emphasis: 'muted',
                      label: `${origForkPct}% 主干存盘`,
                      placement: ['below', 'left'],
                    },
                    {
                      key: 'fork-150',
                      point: { x: decayStartPct, y: 1.0 },
                      emphasis: 'strong',
                      label: `${decayStartPct}% 新退火起点`,
                      placement: ['above', 'left'],
                    },
                  ]
                : [
                    {
                      key: 'fork-single',
                      point: { x: origForkPct, y: 1.0 },
                      emphasis: 'strong',
                      label: `退火起点 ${origForkPct}%`,
                      placement: ['below', 'left'],
                    },
                  ]
            }
          />

          <p className="lab-lrc__readout" aria-live="polite">
            {horizon > 1 ? (
              <>
                注意看图里的<b>分叉结构</b>：追加预算并不会“改写已经跑过的 95% 历史”！团队平时让{' '}
                <b>WSD 恒定主干</b>一直维持 1.0× 高位巡航并定期存盘：原计划 100% 交付版是从{' '}
                <b>{origForkPct}%</b> 主干存盘点分叉出去单独退火的；追加 50% 词元预算后，只需从主干
                继续往前推进到 <b>{decayStartPct}%</b> 再分叉出新退火版本。相比之下，按 100% 锁死的
                <b>余弦调度</b>早已在 100% 处贴底 0.10×，很难无缝续训。
              </>
            ) : (
              <>
                当训练预算提前确定（100% 结束）时，余弦衰减全程平滑下降，而 WSD 在 5%–
                {origForkPct}% 保持高位巡航，仅在最后 <b>{wsdDecayPct}%</b> 快速退火降落——Hägele
                等（2024）的对照实验显示，两者在相同预算下最终验证损失十分接近，而 WSD
                保留了随时从主干存盘点分叉续训的灵活性。
              </>
            )}
          </p>
        </>
      ) : tab === 'clip' ? (
        <>
          <div className="lab-lrc__controls">
            <ToggleGroup
              aria-label="选择典型异常梯度"
              options={GRADIENT_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
              value={presetKey}
              onChange={applyPreset}
            />
            <div className="lab-lrc__sliders">
              <Slider
                label="梯度分量 gₓ"
                labelWidth="6.4em"
                min={0.2}
                max={4.8}
                step={0.2}
                value={gx}
                valueText={gx.toFixed(1)}
                onChange={(v) => {
                  setGx(v);
                  setPresetKey('');
                }}
              />
              <Slider
                label="梯度分量 gᵧ"
                labelWidth="6.4em"
                min={0.2}
                max={4.8}
                step={0.2}
                value={gy}
                valueText={gy.toFixed(1)}
                onChange={(v) => {
                  setGy(v);
                  setPresetKey('');
                }}
              />
              <Slider
                label="裁剪阈值 c"
                labelWidth="6.4em"
                min={0.5}
                max={2.0}
                step={0.5}
                value={threshold}
                valueText={threshold.toFixed(1)}
                onChange={(v) => {
                  setThreshold(v);
                  setPresetKey('');
                }}
              />
            </div>
          </div>

          <div className="lab-lrc__clip-stage">
            <svg
              className="lab-lrc__svg"
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-label={`原始梯度 [${gx.toFixed(1)}, ${gy.toFixed(1)}]：全局范数裁剪方向零偏转，逐分量截断偏转 ${clip.elementAngleErrorDeg.toFixed(1)} 度`}
            >
              <defs>
                <marker
                  id={`${arrowBase}-raw`}
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6 Z" fill="var(--color-ink-3)" />
                </marker>
                <marker
                  id={`${arrowBase}-global`}
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6 Z" fill="var(--ink-v)" />
                </marker>
                <marker
                  id={`${arrowBase}-elem`}
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6 Z" fill="var(--ink-q)" />
                </marker>
              </defs>

              <line x1={ox} y1={oy} x2={toSvgX(MAX_COORD)} y2={oy} className="lab-lrc__axis" />
              <line x1={ox} y1={oy} x2={ox} y2={toSvgY(MAX_COORD)} className="lab-lrc__axis" />
              {[1, 2, 3, 4, 5].map((tick) => (
                <g key={`t-${tick}`}>
                  <text
                    x={toSvgX(tick)}
                    y={oy + 14}
                    textAnchor="middle"
                    className="lab-lrc__axis-text"
                  >
                    {tick}
                  </text>
                  <text
                    x={ox - 8}
                    y={toSvgY(tick) + 3}
                    textAnchor="end"
                    className="lab-lrc__axis-text"
                  >
                    {tick}
                  </text>
                </g>
              ))}

              <rect
                x={ox}
                y={toSvgY(clip.threshold)}
                width={radiusX}
                height={radiusY}
                fill="none"
                stroke="var(--ink-q)"
                strokeDasharray="3 3"
                strokeWidth={1.2}
              />
              <path
                d={`M ${ox + radiusX} ${oy} A ${radiusX} ${radiusY} 0 0 0 ${ox} ${oy - radiusY}`}
                fill="color-mix(in srgb, var(--ink-v) 10%, transparent)"
                stroke="var(--ink-v)"
                strokeWidth={1.4}
              />

              <line
                x1={ox}
                y1={oy}
                x2={toSvgX(clip.raw[0])}
                y2={toSvgY(clip.raw[1])}
                stroke="var(--color-ink-3)"
                strokeDasharray="4 3"
                strokeWidth={1.6}
                markerEnd={`url(#${arrowBase}-raw)`}
              />
              <text
                x={Math.min(SVG_W - 26, toSvgX(clip.raw[0]) + 6)}
                y={Math.max(18, toSvgY(clip.raw[1]) - 4)}
                className="lab-lrc__vec-label"
                fill="var(--color-ink-2)"
              >
                原梯度 g
              </text>

              <line
                x1={ox}
                y1={oy}
                x2={toSvgX(clip.elementClipped[0])}
                y2={toSvgY(clip.elementClipped[1])}
                stroke="var(--ink-q)"
                strokeWidth={2.2}
                markerEnd={`url(#${arrowBase}-elem)`}
              />

              <line
                x1={ox}
                y1={oy}
                x2={toSvgX(clip.globalClipped[0])}
                y2={toSvgY(clip.globalClipped[1])}
                stroke="var(--ink-v)"
                strokeWidth={2.6}
                markerEnd={`url(#${arrowBase}-global)`}
              />
            </svg>

            <div className="lab-lrc__kpis" aria-live="polite">
              <div className="lab-lrc__kpi">
                <span className="lab-lrc__kpi-label">原梯度模长 ‖g‖₂</span>
                <b className="lab-lrc__kpi-val">
                  {clip.rawNorm.toFixed(2)}（{clip.triggered ? '触发裁剪' : '未超阈值'}）
                </b>
              </div>
              <div className="lab-lrc__kpi">
                <span className="lab-lrc__kpi-label">全局 L2 裁剪（保向）</span>
                <b className="lab-lrc__kpi-val">
                  [{clip.globalClipped[0].toFixed(2)}, {clip.globalClipped[1].toFixed(2)}] · 偏转
                  0.0°
                </b>
              </div>
              <div className="lab-lrc__kpi">
                <span className="lab-lrc__kpi-label">逐分量硬截断</span>
                <b className="lab-lrc__kpi-val">
                  [{clip.elementClipped[0].toFixed(2)}, {clip.elementClipped[1].toFixed(2)}] · 偏转{' '}
                  {clip.elementAngleErrorDeg.toFixed(1)}°
                </b>
              </div>
            </div>
          </div>

          <div className="lab-lrc__legend">
            <span className="lab-lrc__legend-item">
              <span className="lab-lrc__swatch lab-lrc__swatch--global" aria-hidden="true" />
              全局 L2 范数裁剪（停在半径 c 圆弧上，方向精确一致）
            </span>
            <span className="lab-lrc__legend-item">
              <span className="lab-lrc__swatch lab-lrc__swatch--elem" aria-hidden="true" />
              逐分量截断（撞上正方形边框，向 45° 偏转）
            </span>
            <span className="lab-lrc__legend-item">
              <span className="lab-lrc__swatch lab-lrc__swatch--raw" aria-hidden="true" />
              原始梯度向量 g
            </span>
          </div>

          <p className="lab-lrc__readout" aria-live="polite">
            {clip.triggered ? (
              <>
                原梯度{' '}
                <b>
                  [{gx.toFixed(1)}, {gy.toFixed(1)}]
                </b>{' '}
                的模长达 <b>{clip.rawNorm.toFixed(2)}</b>
                ，超过阈值 {clip.threshold.toFixed(1)}。全局范数裁剪将整个向量同乘{' '}
                {(clip.threshold / clip.rawNorm).toFixed(2)}，得到{' '}
                <b>
                  [{clip.globalClipped[0].toFixed(2)}, {clip.globalClipped[1].toFixed(2)}]
                </b>
                ，步长受控且<b>方向偏转严格为 0°</b>
                ；而逐分量截断把坐标硬掐在正方形内，导致下降方向偏斜了{' '}
                <b>{clip.elementAngleErrorDeg.toFixed(1)}°</b>。
              </>
            ) : (
              <>
                当前原梯度模长 <b>{clip.rawNorm.toFixed(2)}</b> 未超过阈值{' '}
                {clip.threshold.toFixed(1)}
                ，全局梯度裁剪完全不介入，让正常训练按原步长推进。试着切到“偏斜尖峰 [1,
                4]”观察两种裁剪的方向差异。
              </>
            )}
          </p>
        </>
      ) : (
        <>
          <div className="lab-lrc__controls">
            <ToggleGroup
              aria-label="选择任务梯度情景"
              options={ADAMW_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
              value={adamPresetKey}
              onChange={applyAdamPreset}
            />
            <div className="lab-lrc__sliders">
              <Slider
                label="衰减系数 λ"
                labelWidth="6.8em"
                min={0.02}
                max={0.5}
                step={0.02}
                value={decayLambda}
                valueText={decayLambda.toFixed(2)}
                onChange={(v) => {
                  setDecayLambda(v);
                  setAdamPresetKey('');
                }}
              />
              <Slider
                label="学习率 η"
                labelWidth="6.8em"
                min={0.005}
                max={0.03}
                step={0.005}
                value={adamLr}
                valueText={adamLr.toFixed(3)}
                onChange={(v) => {
                  setAdamLr(v);
                  setAdamPresetKey('');
                }}
              />
              <Slider
                label="任务梯度幅值"
                labelWidth="6.8em"
                min={0}
                max={2.0}
                step={0.2}
                value={taskGradAmp}
                valueText={taskGradAmp === 0 ? '0（纯衰减）' : `±${taskGradAmp.toFixed(1)}`}
                onChange={(v) => {
                  setTaskGradAmp(v);
                  setAdamPresetKey('');
                }}
              />
            </div>
          </div>

          <div className="lab-lrc__kpis" aria-live="polite">
            <div className="lab-lrc__kpi">
              <span className="lab-lrc__kpi-label">第 1 步后：Adam + L2</span>
              <b className="lab-lrc__kpi-val">{adamSim.step1L2.toFixed(4)}</b>
            </div>
            <div className="lab-lrc__kpi">
              <span className="lab-lrc__kpi-label">第 1 步后：AdamW</span>
              <b className="lab-lrc__kpi-val">{adamSim.step1AdamW.toFixed(4)}</b>
            </div>
            <div className="lab-lrc__kpi">
              <span className="lab-lrc__kpi-label">25 步后：Adam + L2</span>
              <b className="lab-lrc__kpi-val">{adamSim.finalL2.toFixed(4)}</b>
            </div>
            <div className="lab-lrc__kpi">
              <span className="lab-lrc__kpi-label">
                25 步后：AdamW（目标 {adamSim.finalTarget.toFixed(4)}）
              </span>
              <b className="lab-lrc__kpi-val">{adamSim.finalAdamW.toFixed(4)}</b>
            </div>
          </div>

          <LinePlot
            aria-label="初值 1.0 在 25 步内 Adam+L2 正则与解耦 AdamW 的权重衰减轨迹对比"
            height={220}
            marginLeft={50}
            x={{
              domain: [0, 25],
              ticks: [0, 5, 10, 15, 20, 25],
              label: '更新步数 t',
            }}
            y={{
              domain: [adamYMin, adamYMax],
              ticks: [adamYMin, Number(((adamYMin + 1.0) / 2).toFixed(2)), 1.0],
              format: (v) => v.toFixed(2),
              label: '权重值 w',
            }}
            series={[
              {
                key: 'adamw',
                variant: 'main',
                points: adamWPts,
                label: {
                  text: 'AdamW（按 ηλ 精准解耦衰减）',
                  at: adamWPts[18] ?? { x: 18, y: 0.98 },
                  placement: 'above',
                },
              },
              {
                key: 'adaml2',
                variant: 'reference',
                points: l2Pts,
                label: {
                  text: 'Adam + L2（混入自适应分母）',
                  at: l2Pts[16] ?? { x: 16, y: 0.85 },
                  placement: 'below',
                },
              },
            ]}
          />

          <p className="lab-lrc__readout" aria-live="polite">
            {taskGradAmp === 0 ? (
              <>
                任务梯度为 0 时，试着来回拖动 <b>衰减系数 λ</b>（从 0.02 拖到 0.50）：你会发现{' '}
                <b>Adam + L2</b> 的曲线<b>纹丝不动</b>（第 1 步永远卡在{' '}
                <b>{adamSim.step1L2.toFixed(4)}</b>，25 步后一律掉到{' '}
                <b>{adamSim.finalL2.toFixed(4)}</b>）——因为分子分母里的 λ 被自适应除法彻底约掉了！而{' '}
                <b>AdamW</b> 严格按 1 − ηλ = {(1 - adamLr * decayLambda).toFixed(4)} 每步精准收缩。
              </>
            ) : (
              <>
                加入 ±{taskGradAmp.toFixed(1)} 的零均值任务梯度波动后，二阶矩分母 √v̂ 变大，顺带把{' '}
                <b>Adam + L2</b> 的正则项一起除小了（25 步后停在 <b>{adamSim.finalL2.toFixed(4)}</b>
                ）；而 <b>AdamW</b> 无论任务梯度是大是小，都稳稳按设定比例收敛到{' '}
                <b>{adamSim.finalAdamW.toFixed(4)}</b>（贴近理论目标{' '}
                {adamSim.finalTarget.toFixed(4)}）。
              </>
            )}
          </p>
        </>
      )}
    </div>
  );
}
