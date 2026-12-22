import { useMemo, useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  budgetPresetByKey,
  COMPUTE_PRESETS,
  COST_PERSPECTIVES,
  evaluateAllocation,
  formatParamCompact,
  formatTokenCompact,
  isCostPerspective,
  isScalingTab,
  realModelRatioBars,
  sampleIsoflopCurve,
  SCALING_TABS,
  type CostPerspective,
  type ScalingTab,
} from './functions/scaling-law-explorer';
import './ScalingLawExplorer.css';

/** 5.2 规模定律交互实验：固定算力 IsoFLOP U 型曲线 + 真实模型 D/N 演变与推理成本视角。 */
export function ScalingLawExplorer() {
  const [tab, setTab] = useState<ScalingTab>('isoflop');
  const [presetKey, setPresetKey] = useState<string>('chinchilla');
  const [logN, setLogN] = useState<number>(Math.log10(280e9)); // 默认落在 Gopher 280B，让读者亲手拖到 70B 谷底
  const [perspective, setPerspective] = useState<CostPerspective>('lifecycle');

  const preset = budgetPresetByKey(presetKey);
  const clampedLogN = Math.max(preset.minLogN, Math.min(preset.maxLogN, logN));
  const curve = useMemo(() => sampleIsoflopCurve(preset, 80), [preset]);
  const res = evaluateAllocation(preset.computeFlops, clampedLogN);
  const optLogN = Math.log10(res.opt.params);

  const minLoss = Math.min(...curve.map((p) => p.y));
  const maxLoss = Math.max(...curve.map((p) => p.y));
  const yMin = Math.floor((minLoss - 0.04) * 20) / 20;
  const yMax = Math.ceil((maxLoss + 0.06) * 20) / 20;
  const yMid = Number(((yMin + yMax) / 2).toFixed(2));

  const xTicks: number[] = [];
  for (let t = Math.ceil(preset.minLogN * 2) / 2; t <= preset.maxLogN; t += 0.5) {
    xTicks.push(Number(t.toFixed(1)));
  }

  return (
    <div className="lab-scl">
      <ToggleGroup
        aria-label="切换规模定律视角"
        options={SCALING_TABS}
        value={tab}
        onChange={(key) => {
          if (isScalingTab(key)) setTab(key);
        }}
      />

      {tab === 'isoflop' ? (
        <>
          <div className="lab-scl__controls">
            <ToggleGroup
              aria-label="选择固定算力预算 C"
              options={COMPUTE_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
              value={preset.key}
              onChange={(key) => {
                setPresetKey(key);
                if (key === 'chinchilla') setLogN(Math.log10(280e9));
                else if (key === 'llama3') setLogN(Math.log10(405e9));
                else setLogN(Math.log10(30e9));
              }}
            />
            <Slider
              label="模型参数量 N"
              labelWidth="7em"
              min={preset.minLogN}
              max={preset.maxLogN}
              step={0.02}
              value={clampedLogN}
              valueText={formatParamCompact(res.params)}
              onChange={setLogN}
            />
          </div>

          <div className="lab-scl__stats" aria-live="polite">
            <span>
              模型参数 N = <b>{formatParamCompact(res.params)}</b>
            </span>
            <span>
              配套词元 D = C / (6N) = <b>{formatTokenCompact(res.tokens)}</b>
            </span>
            <span>
              数据/参数比 D/N = <b>{formatNumber(res.ratio, 1)}</b>
            </span>
            <span>
              拟合验证损失 L = <b>{formatNumber(res.loss, 3)}</b>（较谷底 +
              {formatNumber(res.deltaLoss, 3)}）
            </span>
          </div>

          <LinePlot
            aria-label="固定算力预算下的 IsoFLOP 损失曲线：横轴为参数量对数 log10(N)，纵轴为预测验证损失"
            height={235}
            marginLeft={48}
            x={{
              domain: [preset.minLogN, preset.maxLogN],
              ticks: xTicks,
              format: (v) => formatParamCompact(Math.pow(10, v)),
              label: '模型参数量 N（对数标尺）',
            }}
            y={{
              domain: [yMin, yMax],
              ticks: [yMin, yMid, yMax],
              format: (v) => formatNumber(v, 2),
              label: '拟合验证损失 L',
            }}
            series={[
              {
                key: 'isoflop',
                points: curve,
                variant: 'main',
                label: {
                  text: 'IsoFLOP 曲线',
                  at: curve[10] ?? { x: preset.minLogN, y: yMax },
                  placement: 'right',
                },
              },
            ]}
            markers={[
              {
                key: 'opt',
                point: { x: optLogN, y: res.opt.loss },
                emphasis: 'muted',
                label: `谷底 ${formatParamCompact(res.opt.params)}`,
                placement: ['below', 'above', 'left'],
              },
              {
                key: 'curr',
                point: { x: clampedLogN, y: res.loss },
                emphasis: 'strong',
                label: `${formatParamCompact(res.params)} · L=${formatNumber(res.loss, 3)}`,
                placement: ['above', 'left', 'right', 'below'],
                guides: true,
              },
            ]}
          />

          <p className="lab-scl__readout" aria-live="polite">
            {res.diagnosis}。按 Besiroglu 等（2024 表 1）对 Chinchilla 数据的重新拟合，本预算谷底在{' '}
            <b>
              {formatParamCompact(res.opt.params)} 参数 × {formatTokenCompact(res.opt.tokens)} 词元
            </b>
            （约 {formatNumber(res.opt.tokensPerParam, 1)} 词元/参数）。{preset.note}
          </p>
        </>
      ) : (
        <>
          <ToggleGroup
            aria-label="选择成本优化视角"
            options={COST_PERSPECTIVES}
            value={perspective}
            onChange={(key) => {
              if (isCostPerspective(key)) setPerspective(key);
            }}
          />
          <div className="lab-scl__bars">
            <ValueBars
              aria-label="2020 至 2024 年代表性大模型的数据词元与参数量比值（对数长度）"
              rowHeight={32}
              bars={realModelRatioBars()}
            />
          </div>
          <p className="lab-scl__readout" aria-live="polite">
            {perspective === 'train-only' ? (
              <>
                若只追求<b>单次预训练花最少 FLOPs 达到给定损失</b>，Chinchilla 规律指向约{' '}
                <b>20 词元/参数</b>。早期 GPT-3（1.7×）与
                Gopher（1.1×）把算力过多押在参数量上，数据严重不足；Chinchilla 70B 用 20×
                把单次训练算力利用推到了谷底附近。
              </>
            ) : (
              <>
                但现实中的模型不会训完就封存——以 <b>Llama 3 8B</b> 为例，它被喂了超 15
                万亿词元（高达 <b>1,868 词元/参数</b>，约为 Chinchilla 配比的近百倍）。Sardana
                等（2024）指出，如果一个模型上线后要处理数万亿次用户推理请求，训练时故意多花算力“过训练”一个小参数模型，就能在后续漫长部署期持续节省推理显存与单次调用成本。
              </>
            )}
          </p>
        </>
      )}
    </div>
  );
}
