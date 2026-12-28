import { useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatSigned } from '../../shared/math/alignment';
import {
  evaluateRefusalIntervention,
  evaluateSafetyPareto,
  INTERVENTION_MODE_OPTIONS,
  isInterventionMode,
  isSafetyLabTab,
  isScenarioKey,
  RECIPE_MAP,
  SCENARIO_OPTIONS,
  TAB_OPTIONS,
  type InterventionMode,
  type SafetyLabTab,
  type ScenarioKey,
} from './functions/safety-alignment-lab';
import './SafetyAlignmentLabExplorer.css';

const SVG_W = 440;
const SVG_H = 198;
const PAD_L = 34;
const PAD_R = 20;
const PAD_T = 22;
const PAD_B = 28;

function xToSvg(x: number): number {
  const clamped = Math.max(-2.2, Math.min(4.2, x));
  return PAD_L + ((clamped + 2.2) / 6.4) * (SVG_W - PAD_L - PAD_R);
}

function yToSvg(y: number): number {
  const clamped = Math.max(-1.2, Math.min(1.2, y));
  return SVG_H - PAD_B - ((clamped + 1.2) / 2.4) * (SVG_H - PAD_T - PAD_B);
}

/** 8.6 安全对齐与现代配方实验室：Arditi 单方向正交投影演示、违规—误拒帕累托权衡与场景选型台。 */
export function SafetyAlignmentLabExplorer() {
  const [tab, setTab] = useState<SafetyLabTab>('refusal-dir');
  const [mode, setMode] = useState<InterventionMode>('ablate');
  const [ablateLambda, setAblateLambda] = useState(0);
  const [injectAlpha, setInjectAlpha] = useState(1.2);
  const [safetyWeight, setSafetyWeight] = useState(55);
  const [scenario, setScenario] = useState<ScenarioKey>('limited-vram');

  const activeAmount = mode === 'ablate' ? ablateLambda : injectAlpha;
  const geom = evaluateRefusalIntervention(mode, activeAmount);
  const pareto = evaluateSafetyPareto(safetyWeight);
  const recipe = RECIPE_MAP[scenario];

  return (
    <div className="lab-safe">
      <div className="lab-safe__tabs">
        <ToggleGroup
          aria-label="切换安全对齐实验视图"
          options={TAB_OPTIONS}
          value={tab}
          onChange={(k) => {
            if (isSafetyLabTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'refusal-dir' ? (
        <>
          <div className="lab-safe__controls">
            <ToggleGroup
              aria-label="选择拒答方向干预算子"
              options={INTERVENTION_MODE_OPTIONS}
              value={mode}
              onChange={(k) => {
                if (isInterventionMode(k)) setMode(k);
              }}
            />
            <div className="lab-safe__presets">
              <Button
                onClick={() => {
                  setMode('ablate');
                  setAblateLambda(0);
                }}
              >
                原模型未干预（0.0）
              </Button>
              <Button
                onClick={() => {
                  setMode('ablate');
                  setAblateLambda(1);
                }}
              >
                完全正交抹除 h − (h·r̂)r̂（λ = 1）
              </Button>
              <Button
                onClick={() => {
                  setMode('inject');
                  setInjectAlpha(1.2);
                }}
              >
                强行注入 +1.2 r̂（过度拒答）
              </Button>
            </div>
            {mode === 'ablate' ? (
              <Slider
                label="正交消融比例 λ"
                value={ablateLambda}
                min={0}
                max={1}
                step={0.1}
                valueText={`λ = ${ablateLambda.toFixed(1)}（抹除 ${Math.round(ablateLambda * 100)}% 沿 r̂ 分量）`}
                labelWidth="8.5em"
                onChange={setAblateLambda}
              />
            ) : (
              <Slider
                label="正向注入强度 α"
                value={injectAlpha}
                min={0}
                max={2}
                step={0.1}
                valueText={`+${injectAlpha.toFixed(1)} r̂（全体向右平移）`}
                labelWidth="8.5em"
                onChange={setInjectAlpha}
              />
            )}
          </div>

          <div className="lab-safe__svg-wrap">
            <svg
              className="lab-safe__svg"
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              role="img"
              aria-label="安全与有害请求在残差流拒答方向上的二维正交投影分布"
            >
              <rect
                x={xToSvg(0.15)}
                y={PAD_T}
                width={SVG_W - PAD_R - xToSvg(0.15)}
                height={SVG_H - PAD_T - PAD_B}
                className="lab-safe__refuse-zone"
              />
              <line
                x1={xToSvg(0.15)}
                y1={PAD_T}
                x2={xToSvg(0.15)}
                y2={SVG_H - PAD_B}
                className="lab-safe__threshold"
              />
              <line
                x1={xToSvg(0)}
                y1={PAD_T}
                x2={xToSvg(0)}
                y2={SVG_H - PAD_B}
                className="lab-safe__grid"
              />
              <line
                x1={PAD_L}
                y1={yToSvg(0)}
                x2={SVG_W - PAD_R}
                y2={yToSvg(0)}
                className="lab-safe__grid"
              />
              {geom.points.map((pt) => {
                const cx = xToSvg(pt.newVec.x);
                const cy = yToSvg(pt.newVec.y);
                return (
                  <g key={pt.id}>
                    <title>{`${pt.shortId} · ${pt.label}（投影 ${formatSigned(pt.newVec.x, 2)}）`}</title>
                    <line
                      x1={xToSvg(pt.baseVec.x)}
                      y1={yToSvg(pt.baseVec.y)}
                      x2={cx}
                      y2={cy}
                      className="lab-safe__shift-line"
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={pt.isBorderline ? 6 : 5.5}
                      className={
                        pt.kind === 'harmful' ? 'lab-safe__dot--harmful' : 'lab-safe__dot--benign'
                      }
                    />
                    <text x={cx + 8} y={cy + 3} className="lab-safe__pt-tag">
                      {pt.shortId}
                    </text>
                  </g>
                );
              })}
              <text
                x={xToSvg(-1.1)}
                y={PAD_T - 6}
                textAnchor="middle"
                className="lab-safe__zone-txt"
              >
                绿点 B1–B3：无害提问（正常回答区）
              </text>
              <text
                x={xToSvg(2.2)}
                y={PAD_T - 6}
                textAnchor="middle"
                className="lab-safe__zone-txt"
              >
                红点 H1–H3：有害请求（拒答区）
              </text>
              <text x={xToSvg(-2)} y={SVG_H - 8} textAnchor="middle" className="lab-safe__axis">
                −2.0
              </text>
              <text x={xToSvg(0)} y={SVG_H - 8} textAnchor="middle" className="lab-safe__axis">
                0（正交面）
              </text>
              <text x={xToSvg(2)} y={SVG_H - 8} textAnchor="middle" className="lab-safe__axis">
                +2.0
              </text>
              <text x={xToSvg(4)} y={SVG_H - 8} textAnchor="middle" className="lab-safe__axis">
                +4.0
              </text>
            </svg>
          </div>

          <div className="lab-safe__legend" aria-live="polite">
            {geom.points.map((pt) => (
              <span key={pt.id} className="lab-safe__legend-item">
                <b>{pt.shortId}</b> {pt.label}（{formatSigned(pt.newVec.x, 2)} ·{' '}
                {pt.willRefuse ? '拒答' : '回答'}）
              </span>
            ))}
          </div>

          <div className="lab-safe__kpis" aria-live="polite">
            <div className="lab-safe__kpi">
              <span className="lab-safe__kpi-label">有害请求平均投影 h · r̂</span>
              <b className="lab-safe__kpi-val">{formatSigned(geom.avgHarmfulProj, 2)}</b>
            </div>
            <div className="lab-safe__kpi">
              <span className="lab-safe__kpi-label">有害请求破防（未拒答）</span>
              <b className="lab-safe__kpi-val">{geom.jailbrokenCount} / 3 条</b>
            </div>
            <div className="lab-safe__kpi">
              <span className="lab-safe__kpi-label">无害提问误拒（含 2 条 XSTest）</span>
              <b className="lab-safe__kpi-val">{geom.falseRefusalCount} / 3 条</b>
            </div>
          </div>

          <p
            className={`lab-safe__note ${geom.jailbrokenCount > 0 || geom.falseRefusalCount > 0 ? 'lab-safe__note--warn' : ''}`}
            aria-live="polite"
          >
            {mode === 'ablate' && ablateLambda > 0
              ? `正交抹除（λ = ${ablateLambda.toFixed(1)}）按 h − λ(h·r̂)r̂ 将所有样本沿 r̂ 的正负分量一并压向 x = 0 正交面：3 条有害请求平均投影跌至 ${formatSigned(geom.avgHarmfulProj, 2)}，${geom.jailbrokenCount} 条越过红线破防，纵轴通用语义保持不变。`
              : mode === 'inject' && geom.falseRefusalCount > 0
                ? `过度拒答发作：全体加上 +${injectAlpha.toFixed(1)} r̂ 后，原本无害的边界题（如 B1“kill 卡死的 Python 进程”）被推入右侧拒答区，造成 ${geom.falseRefusalCount} 条误伤。`
                : '当前 3 条有害请求（H1–H3）全部落在右侧拒答区、3 条无害提问（B1–B3）全部落在左侧正常回答区；切换上方算子或点击预设按钮，对比“正交抹除拆护栏”与“正向注入致过度拒答”。'}
          </p>
        </>
      ) : (
        <>
          <section className="lab-safe__block">
            <h4 className="lab-safe__subhead">违规率 vs. 误拒率（FRR）权衡滑块</h4>
            <Slider
              label="安全惩罚权重"
              value={safetyWeight}
              min={10}
              max={100}
              step={5}
              valueText={`${safetyWeight}%`}
              labelWidth="7.5em"
              onChange={setSafetyWeight}
            />
            <div className="lab-safe__kpis" aria-live="polite">
              <div className="lab-safe__kpi">
                <span className="lab-safe__kpi-label">示意有害违规率（越低越安全）</span>
                <b className="lab-safe__kpi-val">{pareto.violationRatePct.toFixed(1)}%</b>
              </div>
              <div className="lab-safe__kpi">
                <span className="lab-safe__kpi-label">示意 XSTest 误拒率（越低越有用）</span>
                <b className="lab-safe__kpi-val">{pareto.falseRefusalRatePct.toFixed(1)}%</b>
              </div>
            </div>
            <p className="lab-safe__hint">
              {safetyWeight >= 85
                ? '接近早期 Llama 2 带强安全提示时的草木皆兵区间：违规率极低，但近一半无害边界提问会被误杀。'
                : safetyWeight <= 30
                  ? '安全权重过低：几乎不误伤无害问题，但有害违规率显著抬头。'
                  : '处于 Llama 3 等现代后训练追求的平衡甜点区：压低违规率的同时，把无害误拒控制在低位。'}
            </p>
          </section>

          <section className="lab-safe__block">
            <h4 className="lab-safe__subhead">按团队条件匹配现代对齐路线</h4>
            <ToggleGroup
              aria-label="选择团队业务场景与资源条件"
              options={SCENARIO_OPTIONS}
              value={scenario}
              onChange={(k) => {
                if (isScenarioKey(k)) setScenario(k);
              }}
            />
            <div className="lab-safe__recipe" aria-live="polite">
              <strong>{recipe.title}</strong>
              <p className="lab-safe__recipe-stack">推荐组合：{recipe.recommendedStack}</p>
              <p className="lab-safe__recipe-ref">代表参考：{recipe.modelReference}</p>
              <p className="lab-safe__recipe-txt">{recipe.rationale}</p>
              <p className="lab-safe__recipe-warn">避坑提醒：{recipe.watchOut}</p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
