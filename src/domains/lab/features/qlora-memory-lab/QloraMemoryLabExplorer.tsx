import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  findNearestLevel,
  formatFitBadge,
  getNf4Benchmark,
  getQloraComparison,
  isQloraModelChoice,
  isQloraTab,
  NF4_QUANT_LEVELS,
  OUTLIER_PRESETS,
  QLORA_MODEL_OPTIONS,
  QLORA_RANK_OPTIONS,
  QLORA_TAB_OPTIONS,
  simulateOutlierCrushing,
  UNIFORM_INT4_LEVELS,
  type QloraModelChoice,
  type QloraTab,
} from './functions/qlora-memory-lab';
import './QloraMemoryLabExplorer.css';

function fmtGiB(v: number): string {
  return v >= 1024 ? `${(v / 1024).toFixed(2)} TiB` : `${v.toFixed(1)} GiB`;
}

function fmtSigned(v: number, digits = 3): string {
  const clean = Math.abs(v) < 1e-9 ? 0 : v;
  return clean < 0 ? `−${Math.abs(clean).toFixed(digits)}` : clean.toFixed(digits);
}

/** 7.5 QLoRA 单卡显存水位线拆解与 NF4 正态分位量化对比实验室。 */
export function QloraMemoryLabExplorer() {
  const [tab, setTab] = useState<QloraTab>('memory');
  const [modelKey, setModelKey] = useState<QloraModelChoice>('llama1-65b');
  const [rank, setRank] = useState<number>(64);
  const [probeWeight, setProbeWeight] = useState<number>(0.16);
  const [outlierPresetKey, setOutlierPresetKey] = useState<string>('extreme');
  const [outlierMag, setOutlierMag] = useState<number>(10.0);

  const cmp = getQloraComparison(modelKey, rank);
  const methods = [cmp.full, cmp.lora, cmp.qlora] as const;
  const maxTotal = cmp.full.totalGiB;

  const bench = getNf4Benchmark();
  const nf4Probe = findNearestLevel(probeWeight, NF4_QUANT_LEVELS);
  const int4Probe = findNearestLevel(probeWeight, UNIFORM_INT4_LEVELS);
  const outlier = simulateOutlierCrushing(outlierMag);

  const applyOutlierPreset = (key: string) => {
    const found = OUTLIER_PRESETS.find((p) => p.key === key);
    if (!found) return;
    setOutlierPresetKey(found.key);
    setOutlierMag(found.magnitude);
  };

  const toPct = (v: number): number => ((v + 1) / 2) * 100;

  return (
    <div className="lab-qml">
      <div className="lab-qml__tabs">
        <ToggleGroup
          aria-label="切换 QLoRA 实验视图"
          options={QLORA_TAB_OPTIONS}
          value={tab}
          onChange={(k) => {
            if (isQloraTab(k)) setTab(k);
          }}
        />
      </div>

      {tab === 'memory' ? (
        <>
          <div className="lab-qml__controls">
            <ToggleGroup
              aria-label="选择模型规模"
              options={QLORA_MODEL_OPTIONS}
              value={modelKey}
              onChange={(k) => {
                if (isQloraModelChoice(k)) setModelKey(k);
              }}
            />
            <ToggleGroup
              aria-label="选择全线性层 LoRA 秩 r"
              options={QLORA_RANK_OPTIONS}
              value={String(rank)}
              onChange={(k) => setRank(Number(k))}
            />
          </div>

          <div className="lab-qml__bars">
            <div className="lab-qml__section-title">
              总训练显存峰值对比（全线性层挂载，含梯度检查点激活估算）
            </div>
            <ValueBars
              aria-label="三种微调方案的总显存占用对比"
              role="q"
              bars={[
                {
                  key: 'full',
                  label: '全参 BF16',
                  ratio: 1,
                  valueText: fmtGiB(cmp.full.totalGiB),
                },
                {
                  key: 'lora',
                  label: '16位 LoRA',
                  ratio: cmp.lora.totalGiB / maxTotal,
                  valueText: fmtGiB(cmp.lora.totalGiB),
                },
                {
                  key: 'qlora',
                  label: 'QLoRA NF4',
                  ratio: cmp.qlora.totalGiB / maxTotal,
                  valueText: fmtGiB(cmp.qlora.totalGiB),
                },
              ]}
            />
          </div>

          <div className="lab-qml__cards" aria-live="polite">
            {methods.map((m) => {
              const badge = formatFitBadge(m);
              return (
                <article key={m.method} className="lab-qml__card">
                  <header className="lab-qml__card-head">
                    <strong>{m.label}</strong>
                    <span className={`lab-qml__badge lab-qml__badge--${badge.tone}`}>
                      {badge.text}
                    </span>
                  </header>
                  <div className="lab-qml__total">{fmtGiB(m.totalGiB)}</div>
                  <dl className="lab-qml__list">
                    <div>
                      <dt>
                        {m.method === 'qlora-nf4' ? '线性层权重（NF4）' : '线性层权重（BF16）'}
                      </dt>
                      <dd>{fmtGiB(m.frozenWeightsGiB)}</dd>
                    </div>
                    <div>
                      <dt>词表嵌入与输出头（BF16）</dt>
                      <dd>{fmtGiB(m.unquantizedEmbedGiB)}</dd>
                    </div>
                    <div>
                      <dt>双重量化常数</dt>
                      <dd>{m.quantConstantsGiB > 0 ? fmtGiB(m.quantConstantsGiB) : '0 GiB'}</dd>
                    </div>
                    <div>
                      <dt>适配器 + 梯度</dt>
                      <dd>{fmtGiB(m.adapterWeightsGiB + m.gradientsGiB)}</dd>
                    </div>
                    <div>
                      <dt>
                        {m.method === 'qlora-nf4' ? '分页 8-bit 优化器' : 'FP32 AdamW 优化器'}
                      </dt>
                      <dd>{fmtGiB(m.optimizerStatesGiB)}</dd>
                    </div>
                    <div>
                      <dt>激活检查点估算</dt>
                      <dd>{fmtGiB(m.activationEstimateGiB)}</dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>

          <p className="lab-qml__readout" aria-live="polite">
            双重量化（块大小 B₁ = {cmp.dq.blockSize1}、B₂ = {cmp.dq.blockSize2}）将量化常数开销从{' '}
            <b>{cmp.dq.singleQuantBitsPerParam.toFixed(3)} bit/参</b> 压低到{' '}
            <b>{cmp.dq.doubleQuantBitsPerParam.toFixed(3)} bit/参</b>，每参数净省{' '}
            <b>{cmp.dq.savedBitsPerParam.toFixed(3)} bit</b>——在当前模型上直接省下约{' '}
            <b>{cmp.dqSavedGiB.toFixed(2)} GiB</b>（十进制 {(cmp.dqSavedGiB * 1.07374).toFixed(2)}{' '}
            GB）。总显存从全参的 <b>{fmtGiB(cmp.full.totalGiB)}</b> 压降至 QLoRA 的{' '}
            <b>{fmtGiB(cmp.qlora.totalGiB)}</b>
            （压缩 <b>{(cmp.full.totalGiB / cmp.qlora.totalGiB).toFixed(1)}×</b>）。
          </p>
        </>
      ) : tab === 'nf4' ? (
        <>
          <div className="lab-qml__sliders">
            <Slider
              label="拖动测试权重 w（归一化到 [−1, 1]）"
              min={-1}
              max={1}
              step={0.02}
              value={probeWeight}
              valueText={fmtSigned(probeWeight, 2)}
              labelWidth="14em"
              onChange={setProbeWeight}
            />
          </div>

          <div className="lab-qml__kpis" aria-live="polite">
            <div className="lab-qml__kpi">
              <span className="lab-qml__kpi-label">±3σ 截断正态近似 MSE 降幅</span>
              <b className="lab-qml__kpi-val">
                −{bench.mseReductionPct.toFixed(1)}%（相对等距 16 档）
              </b>
            </div>
            <div className="lab-qml__kpi">
              <span className="lab-qml__kpi-label">当前权重 NF4 量化落点（误差）</span>
              <b className="lab-qml__kpi-val">
                {fmtSigned(nf4Probe.snapped, 3)}（|e| = {nf4Probe.absErr.toFixed(3)}）
              </b>
            </div>
            <div className="lab-qml__kpi">
              <span className="lab-qml__kpi-label">当前权重等距 16 档落点（误差）</span>
              <b className="lab-qml__kpi-val">
                {fmtSigned(int4Probe.snapped, 3)}（|e| = {int4Probe.absErr.toFixed(3)}）
              </b>
            </div>
          </div>

          <div className="lab-qml__ruler-box" aria-live="polite">
            <div className="lab-qml__ruler-row">
              <div className="lab-qml__ruler-label">
                <strong>NF4（16 档正态分位点）</strong>
                <span>0 附近密集，边缘稀疏，贴合钟形权重分布</span>
              </div>
              <div className="lab-qml__track">
                {NF4_QUANT_LEVELS.map((lv, idx) => (
                  <span
                    key={idx}
                    className="lab-qml__tick lab-qml__tick--nf4"
                    style={{ left: `${toPct(lv)}%` }}
                  />
                ))}
                <span
                  className="lab-qml__probe"
                  style={{ left: `${toPct(probeWeight)}%` }}
                  aria-hidden="true"
                />
              </div>
            </div>

            <div className="lab-qml__ruler-row">
              <div className="lab-qml__ruler-label">
                <strong>均匀 INT4（16 档等间距）</strong>
                <span>每格固定 0.133，把珍贵档位浪费在稀少尾巴</span>
              </div>
              <div className="lab-qml__track">
                {UNIFORM_INT4_LEVELS.map((lv, idx) => (
                  <span
                    key={idx}
                    className="lab-qml__tick lab-qml__tick--int4"
                    style={{ left: `${toPct(lv)}%` }}
                  />
                ))}
                <span
                  className="lab-qml__probe"
                  style={{ left: `${toPct(probeWeight)}%` }}
                  aria-hidden="true"
                />
              </div>
            </div>
            <div className="lab-qml__axis">
              <span>−1.0</span>
              <span>−0.5</span>
              <span>0.0（权重最密区）</span>
              <span>+0.5</span>
              <span>+1.0</span>
            </div>
          </div>

          <p className="lab-qml__readout" aria-live="polite">
            神经网络权重近似服从以 0 为中心的正态分布，绝大部分数值扎堆在 [−0.5, +0.5] 区间内。NF4
            按正态分布等概率分位排布 16 个离散刻度（保留精确 0.0，呈 7 负 8 正轻微不对称），在 0
            附近的步距收窄至正侧 <b>0.080</b>、负侧 <b>0.091</b>
            （远细于等距 16 档的 <b>0.133</b>）。在 ±3σ 截断正态近似下，NF4 相对等距 16
            档均匀量化的均方误差降幅约 <b>{bench.mseReductionPct.toFixed(1)}%</b>
            （按真实块大小 64 的正态块 absmax 抽样估算，降幅约 14%–16%）。
          </p>
        </>
      ) : (
        <>
          <div className="lab-qml__controls">
            <ToggleGroup
              aria-label="选择离群首富权重情景"
              options={OUTLIER_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
              value={outlierPresetKey}
              onChange={applyOutlierPreset}
            />
            <Slider
              label="离群首富权重幅值"
              labelWidth="8.8em"
              min={0.5}
              max={10.0}
              step={0.5}
              value={outlierMag}
              valueText={`${outlierMag.toFixed(1)}（普通权重最大仅 0.5）`}
              onChange={(v) => {
                setOutlierMag(v);
                setOutlierPresetKey('');
              }}
            />
          </div>

          <div className="lab-qml__kpis" aria-live="polite">
            <div className="lab-qml__kpi">
              <span className="lab-qml__kpi-label">整矩阵统一缩放平均误差</span>
              <b className="lab-qml__kpi-val">
                {outlier.wholeMeanAbsErr.toFixed(3)}（放大 {outlier.errorInflationRatio.toFixed(1)}
                ×）
              </b>
            </div>
            <div className="lab-qml__kpi">
              <span className="lab-qml__kpi-label">每 64 权重分块缩放（普通块）</span>
              <b className="lab-qml__kpi-val">
                {outlier.blockMeanAbsErr.toFixed(3)}（恒定不受影响）
              </b>
            </div>
            <div className="lab-qml__kpi">
              <span className="lab-qml__kpi-label">6 个普通权重被压扁成 0 的个数</span>
              <b className="lab-qml__kpi-val">
                整矩阵 {outlier.wholeCrushedToZero} / 6 · 分块 0 / 6
              </b>
            </div>
          </div>

          <div className="lab-qml__outlier-table-wrap" aria-live="polite">
            <table className="lab-qml__outlier-table">
              <thead>
                <tr>
                  <th>普通原权重</th>
                  <th>整矩阵共用尺子（{outlier.wholeScale.toFixed(1)}）</th>
                  <th>整矩阵误差</th>
                  <th>分块独立尺子（{outlier.blockScale.toFixed(1)}）</th>
                  <th>分块误差</th>
                </tr>
              </thead>
              <tbody>
                {outlier.rows.map((row) => (
                  <tr key={row.original}>
                    <td>{fmtSigned(row.original, 2)}</td>
                    <td className={row.wholeDequant === 0 ? 'lab-qml__cell-warn' : ''}>
                      {fmtSigned(row.wholeDequant, 3)}
                      {row.wholeDequant === 0 ? '（归零！）' : ''}
                    </td>
                    <td>{row.wholeErr.toFixed(3)}</td>
                    <td>{fmtSigned(row.blockDequant, 3)}</td>
                    <td>{row.blockErr.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="lab-qml__readout" aria-live="polite">
            {outlierMag <= 0.5 ? (
              <>
                当矩阵里没有离群大权重时（最大仅
                0.5），整矩阵缩放与分块缩放使用同一把尺子，误差完全一样。试着向右拖动滑块，往矩阵里塞进一个幅值{' '}
                <b>3.0</b> 或 <b>10.0</b> 的“离群首富权重”，观察 6 个普通权重怎样瞬间被压扁！
              </>
            ) : (
              <>
                只因为矩阵别处混进了 1 个幅值 <b>{outlierMag.toFixed(1)}</b>{' '}
                的“离群首富”，整矩阵共用一把尺子被迫把 6 个普通权重全部除以{' '}
                <b>{outlier.wholeScale.toFixed(1)}</b>：其中 <b>{outlier.wholeCrushedToZero} 个</b>
                直接被压成精确 <b>0.000</b>、总共只剩 <b>{outlier.wholeUniqueBuckets}</b>{' '}
                个可区分档位，平均误差暴涨 <b>{outlier.errorInflationRatio.toFixed(1)} 倍</b>！而
                QLoRA 每 64 个权重独立发尺子（再用双重量化把尺子开销从 0.500 压到 0.127
                bit/参），把首富的干扰死死锁在他自己那 1 小队里，其余普通块保住了全部{' '}
                <b>{outlier.blockUniqueBuckets}</b> 个清晰档位。
              </>
            )}
          </p>
        </>
      )}
    </div>
  );
}
