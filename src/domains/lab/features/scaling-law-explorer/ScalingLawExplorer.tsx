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
  evaluateFixedModelData,
  FIXED_MODEL_PRESETS,
  fixedModelByKey,
  formatParamCompact,
  formatTokenCompact,
  isCostPerspective,
  isScalingTab,
  realModelRatioBars,
  sampleFixedModelCurve,
  sampleIsoflopCurve,
  SCALING_TABS,
  type CostPerspective,
  type ScalingTab,
} from './functions/scaling-law-explorer';
import './ScalingLawExplorer.css';

/** 5.3 规模定律交互实验：固定算力 U 型曲线 vs 固定模型持续增数据单调下降 + 真实模型 D/N 演进。 */
export function ScalingLawExplorer() {
  const [tab, setTab] = useState<ScalingTab>('isoflop');
  const [presetKey, setPresetKey] = useState<string>('chinchilla');
  const [logN, setLogN] = useState<number>(Math.log10(280e9));
  const [fixedKey, setFixedKey] = useState<string>('8b');
  const [logD, setLogD] = useState<number>(Math.log10(15e12));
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

  // 固定模型大小 N 时的单调下降曲线
  const fixedPreset = fixedModelByKey(fixedKey);
  const clampedLogD = Math.max(fixedPreset.minLogD, Math.min(fixedPreset.maxLogD, logD));
  const fixedCurve = useMemo(() => sampleFixedModelCurve(fixedPreset, 80), [fixedPreset]);
  const fixedRes = evaluateFixedModelData(fixedPreset, clampedLogD);
  const ref20LogD = Math.log10(fixedRes.ref20Tokens);
  const fMinLoss = Math.min(...fixedCurve.map((p) => p.y));
  const fMaxLoss = Math.max(...fixedCurve.map((p) => p.y));
  const fyMin = Math.floor((fMinLoss - 0.04) * 20) / 20;
  const fyMax = Math.ceil((fMaxLoss + 0.06) * 20) / 20;
  const fyMid = Number(((fyMin + fyMax) / 2).toFixed(2));

  const fxTicks: number[] = [];
  for (let t = Math.ceil(fixedPreset.minLogD * 2) / 2; t <= fixedPreset.maxLogD; t += 0.5) {
    fxTicks.push(Number(t.toFixed(1)));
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
                  text: '固定算力 U 型曲线',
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
      ) : tab === 'fixed-n' ? (
        <>
          <div className="lab-scl__controls">
            <ToggleGroup
              aria-label="选择固定模型大小 N"
              options={FIXED_MODEL_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
              value={fixedPreset.key}
              onChange={(key) => {
                const next = fixedModelByKey(key);
                setFixedKey(next.key);
                setLogD(next.defaultLogD);
              }}
            />
            <Slider
              label="训练词元量 D"
              labelWidth="7em"
              min={fixedPreset.minLogD}
              max={fixedPreset.maxLogD}
              step={0.02}
              value={clampedLogD}
              valueText={formatTokenCompact(fixedRes.tokens)}
              onChange={setLogD}
            />
          </div>

          <div className="lab-scl__stats" aria-live="polite">
            <span>
              固定模型 N = <b>{formatParamCompact(fixedRes.params)}</b>
            </span>
            <span>
              当前训练词元 D = <b>{formatTokenCompact(fixedRes.tokens)}</b>
            </span>
            <span>
              数据/参数比 D/N = <b>{formatNumber(fixedRes.ratio, 1)}×</b>
            </span>
            <span>
              拟合验证损失 L = <b>{formatNumber(fixedRes.loss, 3)}</b>（相对 20× 处{' '}
              {fixedRes.gainVs20x >= 0
                ? `再降 ${formatNumber(fixedRes.gainVs20x, 3)}`
                : `高 ${formatNumber(-fixedRes.gainVs20x, 3)}`}
              ）
            </span>
          </div>

          <LinePlot
            aria-label="固定模型大小 N 下，验证损失随训练词元量 D 持续单调下降的曲线"
            height={235}
            marginLeft={48}
            x={{
              domain: [fixedPreset.minLogD, fixedPreset.maxLogD],
              ticks: fxTicks,
              format: (v) => formatTokenCompact(Math.pow(10, v)),
              label: '训练词元量 D（对数标尺，总算力 C 随 D 增加）',
            }}
            y={{
              domain: [fyMin, fyMax],
              ticks: [fyMin, fyMid, fyMax],
              format: (v) => formatNumber(v, 2),
              label: '拟合验证损失 L',
            }}
            series={[
              {
                key: 'fixed-n',
                points: fixedCurve,
                variant: 'main',
                label: {
                  text: `固定 ${formatParamCompact(fixedPreset.params)} 持续下降`,
                  at: fixedCurve[12] ?? { x: fixedPreset.minLogD, y: fyMax },
                  placement: 'right',
                },
              },
            ]}
            markers={[
              {
                key: 'ref20',
                point: { x: ref20LogD, y: fixedRes.ref20Loss },
                emphasis: 'muted',
                label: `20× 参考点 (${formatTokenCompact(fixedRes.ref20Tokens)})`,
                placement: ['above', 'right'],
              },
              {
                key: 'curr-d',
                point: { x: clampedLogD, y: fixedRes.loss },
                emphasis: 'strong',
                label: `${formatTokenCompact(fixedRes.tokens)} · L=${formatNumber(fixedRes.loss, 3)}`,
                placement: ['below', 'left', 'above'],
                guides: true,
              },
            ]}
          />

          <p className="lab-scl__readout" aria-live="polite">
            注意与标签 1 的根本差别：当模型参数量固定为{' '}
            <b>{formatParamCompact(fixedPreset.params)}</b> 时，只要持续喂入更多不重复的新数据，
            <b>L(N, D) 会沿着曲线单调下降</b>（只是边际收益逐渐递减）。<b>20× 词元/参数</b>
            （本模型约 <b>{formatTokenCompact(fixedRes.ref20Tokens)}</b>
            ）是“给定总算力最省训练费的配比参考”，<b>绝不是这个模型应该停训的上限</b>
            ；继续喂到万亿词元属于“过训练（overtraining）”，换来的是更低损失与更省推理成本，不同于在重复小数据集上死背导致的“过拟合（overfitting）”。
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
