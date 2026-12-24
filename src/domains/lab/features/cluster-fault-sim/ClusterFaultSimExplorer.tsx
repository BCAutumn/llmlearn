import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  CLUSTER_SCENARIO_PRESETS,
  evaluateClusterScenario,
  formatMtbf,
  formatZeroFaultProb,
} from './functions/cluster-fault-sim';
import './ClusterFaultSimExplorer.css';

/** 5.6 万卡集群故障率与有效训练时间（Goodput）交互实验。 */
export function ClusterFaultSimExplorer() {
  const [presetKey, setPresetKey] = useState<string>('llama16k-auto');
  const [gpuPower, setGpuPower] = useState<number>(14);
  const [ckptMin, setCkptMin] = useState<number>(20);
  const [recoveryMin, setRecoveryMin] = useState<number>(10);

  const applyPreset = (key: string) => {
    const found = CLUSTER_SCENARIO_PRESETS.find((p) => p.key === key);
    if (!found) return;
    setPresetKey(found.key);
    setGpuPower(found.gpuPower);
    setCkptMin(found.checkpointIntervalMin);
    setRecoveryMin(found.recoveryTimeMin);
  };

  const { numGpus, result } = evaluateClusterScenario(gpuPower, ckptMin, recoveryMin);
  const activePreset = CLUSTER_SCENARIO_PRESETS.find((p) => p.key === presetKey);
  const effectiveText =
    result.effectiveShare > 0.999 ? '> 99.9%' : formatPercent(result.effectiveShare, 1);

  return (
    <div className="lab-cfs">
      <div className="lab-cfs__controls">
        <ToggleGroup
          aria-label="选择集群规模与运维预设"
          options={CLUSTER_SCENARIO_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
          value={presetKey}
          onChange={applyPreset}
        />
        <div className="lab-cfs__sliders">
          <Slider
            label="集群规模"
            labelWidth="6.2em"
            min={3}
            max={15}
            step={1}
            value={gpuPower}
            valueText={`${numGpus.toLocaleString()} 张 GPU`}
            onChange={(val) => {
              setGpuPower(val);
              setPresetKey('');
            }}
          />
          <Slider
            label="存盘间隔"
            labelWidth="6.2em"
            min={10}
            max={180}
            step={10}
            value={ckptMin}
            valueText={`${ckptMin} 分钟`}
            onChange={(val) => {
              setCkptMin(val);
              setPresetKey('');
            }}
          />
          <Slider
            label="故障重拉"
            labelWidth="6.2em"
            min={5}
            max={120}
            step={5}
            value={recoveryMin}
            valueText={`${recoveryMin} 分钟`}
            onChange={(val) => {
              setRecoveryMin(val);
              setPresetKey('');
            }}
          />
        </div>
      </div>

      <div className="lab-cfs__kpis" aria-live="polite">
        <div className="lab-cfs__kpi">
          <span className="lab-cfs__kpi-label">平均无故障间隔 (MTBF)</span>
          <b className="lab-cfs__kpi-val">{formatMtbf(result.mtbfHours)}</b>
        </div>
        <div className="lab-cfs__kpi">
          <span className="lab-cfs__kpi-label">日均意外中断</span>
          <b className="lab-cfs__kpi-val">
            {result.expectedFaultsPerDay < 0.05
              ? `${result.expectedFaultsPerDay.toFixed(3)} 次/天`
              : `${result.expectedFaultsPerDay.toFixed(1)} 次/天`}
          </b>
        </div>
        <div className="lab-cfs__kpi">
          <span className="lab-cfs__kpi-label">单日全员零故障概率</span>
          <b className="lab-cfs__kpi-val">{formatZeroFaultProb(result.zeroFaultDayProb)}</b>
        </div>
        <div className="lab-cfs__kpi">
          <span className="lab-cfs__kpi-label">有效训练时间占比</span>
          <b className="lab-cfs__kpi-val">{effectiveText}</b>
        </div>
      </div>

      <div className="lab-cfs__bars">
        <ValueBars
          aria-label="集群时间分配：有效推进、检查点回滚浪费与故障停机占比"
          rowHeight={32}
          bars={[
            {
              key: 'effective',
              label: '有效推进训练',
              ratio: result.effectiveShare,
              valueText: effectiveText,
            },
            {
              key: 'rollback',
              label: '回滚重算浪费',
              ratio: result.rollbackShare,
              valueText: formatPercent(result.rollbackShare, 1),
            },
            {
              key: 'downtime',
              label: '停机换卡与重拉',
              ratio: result.downtimeShare,
              valueText: formatPercent(result.downtimeShare, 1),
            },
          ]}
        />
      </div>

      <p className="lab-cfs__readout" aria-live="polite">
        {activePreset ? `${activePreset.note} ` : ''}在 <b>{numGpus.toLocaleString()} 张 GPU</b>{' '}
        同步集群下，单卡极低的日故障率（约 0.047%）会放大为平均每{' '}
        <b>{formatMtbf(result.mtbfHours)}</b> 遭遇一次意外中断；每次中断平均丢掉约{' '}
        <b>{result.avgRollbackMin.toFixed(0)} 分钟</b>进度并停机 <b>{recoveryMin} 分钟</b>
        ，最终有效训练时间占比为 <b>{effectiveText}</b>。
      </p>
    </div>
  );
}
