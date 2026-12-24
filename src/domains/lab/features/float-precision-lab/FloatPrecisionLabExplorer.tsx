import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  evaluateAllFormats,
  FLOAT_LAB_TABS,
  FLOAT_TEST_CASES,
  floatCaseByKey,
  formatQuantizedValue,
  isFloatLabTab,
  runSwampingComparison,
  statusLabel,
  type FloatLabTab,
} from './functions/float-precision-lab';
import './FloatPrecisionLabExplorer.css';

/** 5.6 混合精度浮点比特结构与微小权重更新“吞噬”交互实验。 */
export function FloatPrecisionLabExplorer() {
  const [tab, setTab] = useState<FloatLabTab>('bits');
  const [caseKey, setCaseKey] = useState<string>('act-70k');
  const [stepDelta, setStepDelta] = useState<number>(0.002);

  const activeCase = floatCaseByKey(caseKey);
  const results = evaluateAllFormats(activeCase.value);
  const traj = runSwampingComparison(stepDelta);

  const fp32Pts = traj.steps.map((s, i) => ({ x: s, y: traj.fp32Master[i] ?? 1.5 }));
  const bf16Pts = traj.steps.map((s, i) => ({ x: s, y: traj.pureBf16[i] ?? 1.5 }));
  const yMin = Math.max(
    0.5,
    Math.floor((Math.min(traj.finalFp32, traj.finalBf16) - 0.06) * 10) / 10,
  );

  return (
    <div className="lab-fpl">
      <ToggleGroup
        aria-label="切换混合精度实验视图"
        options={FLOAT_LAB_TABS}
        value={tab}
        onChange={(key) => {
          if (isFloatLabTab(key)) setTab(key);
        }}
      />

      {tab === 'bits' ? (
        <>
          <ToggleGroup
            aria-label="选择典型测试数值"
            options={FLOAT_TEST_CASES.map((c) => ({ key: c.key, label: c.label }))}
            value={activeCase.key}
            onChange={setCaseKey}
          />

          <div className="lab-fpl__rows" aria-live="polite">
            {results.map((res) => {
              const badge = statusLabel(res, activeCase.value);
              const isWarn = badge !== '正常表示';
              const totalPct = (res.format.bits / 32) * 100;
              const signPct = (res.format.signBits / res.format.bits) * 100;
              const expPct = (res.format.expBits / res.format.bits) * 100;
              const mantPct = (res.format.mantBits / res.format.bits) * 100;

              return (
                <div
                  key={res.format.key}
                  className={`lab-fpl__row${isWarn ? ' lab-fpl__row--warn' : ''}`}
                >
                  <div className="lab-fpl__row-top">
                    <span className="lab-fpl__fmt-name">{res.format.label}</span>
                    <span className="lab-fpl__fmt-res">
                      <span className="lab-fpl__val">{formatQuantizedValue(res)}</span>
                      <span className="lab-fpl__badge">{badge}</span>
                    </span>
                  </div>
                  <div className="lab-fpl__bitbar-wrap">
                    <div
                      className="lab-fpl__bitbar"
                      style={{ width: `${totalPct}%` }}
                      aria-label={`${res.format.label} 共 ${res.format.bits} 位：1 位符号、${res.format.expBits} 位指数、${res.format.mantBits} 位尾数`}
                    >
                      <span
                        className="lab-fpl__seg lab-fpl__seg--sign"
                        style={{ width: `${signPct}%` }}
                      >
                        S
                      </span>
                      <span
                        className="lab-fpl__seg lab-fpl__seg--exp"
                        style={{ width: `${expPct}%` }}
                      >
                        E{res.format.expBits}
                      </span>
                      <span
                        className="lab-fpl__seg lab-fpl__seg--mant"
                        style={{ width: `${mantPct}%` }}
                      >
                        M{res.format.mantBits}
                      </span>
                    </div>
                    <span className="lab-fpl__bit-meta">
                      {res.format.bits} 位（1 符号 + {res.format.expBits} 指数 +{' '}
                      {res.format.mantBits} 尾数）· 最大有限值{' '}
                      {res.format.key === 'fp32'
                        ? '≈ 3.40 × 10³⁸'
                        : res.format.key === 'bf16'
                          ? '≈ 3.39 × 10³⁸'
                          : res.format.maxFinite.toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lab-fpl__legend">
            <span className="lab-fpl__legend-item">
              <span className="lab-fpl__swatch lab-fpl__swatch--sign" aria-hidden="true" />S =
              符号位
            </span>
            <span className="lab-fpl__legend-item">
              <span className="lab-fpl__swatch lab-fpl__swatch--exp" aria-hidden="true" />E =
              指数位（决定量程宽窄）
            </span>
            <span className="lab-fpl__legend-item">
              <span className="lab-fpl__swatch lab-fpl__swatch--mant" aria-hidden="true" />M =
              尾数位（决定刻度疏密）
            </span>
          </div>

          <p className="lab-fpl__readout" aria-live="polite">
            当前输入 <b>{activeCase.displayInput}</b>：{activeCase.takeaway}
          </p>
        </>
      ) : (
        <>
          <Slider
            label="单步更新量 Δw"
            labelWidth="7.4em"
            min={0.0005}
            max={0.005}
            step={0.0005}
            value={stepDelta}
            valueText={`−${stepDelta.toFixed(4)} / 步`}
            onChange={setStepDelta}
          />

          <div className="lab-fpl__kpis" aria-live="polite">
            <div className="lab-fpl__kpi">
              <span className="lab-fpl__kpi-label">BF16 在 [1, 2) 半个刻度</span>
              <b className="lab-fpl__kpi-val">0.00391（1/256）</b>
            </div>
            <div className="lab-fpl__kpi">
              <span className="lab-fpl__kpi-label">50 步后（FP32 主权重）</span>
              <b className="lab-fpl__kpi-val">{traj.finalFp32.toFixed(3)}</b>
            </div>
            <div className="lab-fpl__kpi">
              <span className="lab-fpl__kpi-label">50 步后（纯 BF16 更新）</span>
              <b className="lab-fpl__kpi-val">
                {traj.finalBf16.toFixed(3)}
                {traj.bf16Stalled ? '（停滞）' : ''}
              </b>
            </div>
          </div>

          <LinePlot
            aria-label="从 1.5 出发连续 50 步微小更新：FP32 主权重与纯 BF16 直接更新的轨迹对比"
            height={220}
            marginLeft={48}
            x={{
              domain: [0, 50],
              ticks: [0, 10, 20, 30, 40, 50],
              label: '更新步数',
            }}
            y={{
              domain: [yMin, 1.58],
              ticks: [yMin, Number(((yMin + 1.5) / 2).toFixed(2)), 1.5],
              format: (v) => v.toFixed(2),
              label: '权重值 w',
            }}
            series={[
              {
                key: 'fp32',
                variant: 'main',
                points: fp32Pts,
                label: {
                  text: 'FP32 主权重',
                  at: fp32Pts[35] ?? { x: 35, y: 1.4 },
                  placement: 'below',
                },
              },
              {
                key: 'bf16',
                variant: 'reference',
                points: bf16Pts,
                label: {
                  text: '纯 BF16',
                  at: bf16Pts[30] ?? { x: 30, y: 1.5 },
                  placement: 'above',
                },
              },
            ]}
          />

          <p className="lab-fpl__readout" aria-live="polite">
            {traj.bf16Stalled ? (
              <>
                从权重 <b>1.500</b> 出发，当前单步更新 <b>−{stepDelta.toFixed(4)}</b> 小于 BF16 在
                [1, 2) 区间的半个刻度（1/256 ≈ 0.00391）：纯 BF16 每次做完减法都会四舍五入回{' '}
                <b>1.500</b>，连跑 50 步纹丝不动；而 FP32 主权重把微小改动忠实累积到了{' '}
                <b>{traj.finalFp32.toFixed(3)}</b>。试着把滑块向右拖过 0.004 观察变化。
              </>
            ) : (
              <>
                步长 <b>−{stepDelta.toFixed(4)}</b> 跨过了 BF16 的半刻度门槛，纯 BF16
                每一步被迫按整整一格（1/128 ≈ 0.00781）跳变，50 步后反而过冲到了{' '}
                <b>{traj.finalBf16.toFixed(3)}</b>（即 1.5 − 50/128），明显偏离精确的 FP32 主权重（
                <b>{traj.finalFp32.toFixed(3)}</b>）；无论小于还是略大于半刻度，脱离 FP32
                主权重都会破坏训练收敛。
              </>
            )}
          </p>
        </>
      )}
    </div>
  );
}
