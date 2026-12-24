import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { H100_VRAM_GIB, type CheckpointMode } from '../../shared/math/pretraining';
import {
  analyzeTrainingMemory,
  CHECKPOINT_MODES,
  formatGiB,
  isCheckpointMode,
  isWorkloadMode,
  MEMORY_MODELS,
  modelForMemory,
  TRAIN_SEQ_CHOICES,
  WORKLOAD_MODES,
  type WorkloadMode,
} from './functions/training-memory-breakdown';
import './TrainingMemoryBreakdownExplorer.css';

/** 5.4 训练显存墙交互实验：对比推理 BF16 权重与混合精度 AdamW 训练四笔显存账单及激活重计算效果。 */
export function TrainingMemoryBreakdownExplorer() {
  const [modelKey, setModelKey] = useState<string>('llama3-8b');
  const [workload, setWorkload] = useState<WorkloadMode>('training');
  const [microBatch, setMicroBatch] = useState<number>(2);
  const [seqLen, setSeqLen] = useState<number>(4096);
  const [ckptMode, setCkptMode] = useState<CheckpointMode>('none');

  const spec = modelForMemory(modelKey);
  const res = analyzeTrainingMemory(spec, microBatch, seqLen, ckptMode);
  const displayTotal = workload === 'inference' ? res.mem.weightsGiB : res.mem.totalGiB;
  const fitsH100 = displayTotal <= H100_VRAM_GIB;
  const maxBar = Math.max(H100_VRAM_GIB, displayTotal);

  return (
    <div className="lab-tmem">
      <div className="lab-tmem__controls">
        <ToggleGroup
          aria-label="选择模型规模"
          options={MEMORY_MODELS.map((m) => ({ key: m.key, label: m.label }))}
          value={spec.key}
          onChange={setModelKey}
        />
        <ToggleGroup
          aria-label="切换推理或训练负载"
          options={WORKLOAD_MODES}
          value={workload}
          onChange={(key) => {
            if (isWorkloadMode(key)) setWorkload(key);
          }}
        />
        {workload === 'training' && (
          <>
            <ToggleGroup
              aria-label="选择激活重计算策略"
              options={CHECKPOINT_MODES}
              value={ckptMode}
              onChange={(key) => {
                if (isCheckpointMode(key)) setCkptMode(key);
              }}
            />
            <div className="lab-tmem__row">
              <ToggleGroup
                aria-label="选择训练序列长度"
                options={TRAIN_SEQ_CHOICES.map((s) => ({ key: s.key, label: `序列 ${s.label}` }))}
                value={String(seqLen)}
                onChange={(key) => {
                  const found = TRAIN_SEQ_CHOICES.find((s) => s.key === key);
                  if (found !== undefined) setSeqLen(found.value);
                }}
              />
              <Slider
                label="单卡微批 B"
                labelWidth="6.2em"
                min={1}
                max={8}
                step={1}
                value={microBatch}
                valueText={`${microBatch} 条序列`}
                onChange={setMicroBatch}
              />
            </div>
          </>
        )}
      </div>

      <div className="lab-tmem__summary" aria-live="polite">
        <span>
          合计显存需求：<b>{formatGiB(displayTotal)}</b>
        </span>
        <span className={`lab-tmem__verdict${fitsH100 ? '' : ' lab-tmem__verdict--oom'}`}>
          {fitsH100
            ? `可装入单张 80 GiB H100（余约 ${formatGiB(H100_VRAM_GIB - displayTotal)}）`
            : `超出单张 80 GiB H100（约需 ${Math.ceil(displayTotal / H100_VRAM_GIB)} 张卡分摊）`}
        </span>
      </div>

      <div className="lab-tmem__bars">
        <ValueBars
          aria-label="训练显存四笔账单与单张 80 GiB H100 显存上限对照"
          rowHeight={32}
          bars={
            workload === 'inference'
              ? [
                  {
                    key: 'weights',
                    label: 'BF16 模型权重（2 字节/参数）',
                    ratio: res.mem.weightsGiB / maxBar,
                    valueText: formatGiB(res.mem.weightsGiB),
                  },
                  {
                    key: 'h100',
                    label: '单张 H100 显存上限',
                    ratio: H100_VRAM_GIB / maxBar,
                    valueText: '80 GiB',
                  },
                ]
              : [
                  {
                    key: 'weights',
                    label: 'BF16 权重（2 字节/参数）',
                    ratio: res.mem.weightsGiB / maxBar,
                    valueText: formatGiB(res.mem.weightsGiB),
                  },
                  {
                    key: 'grads',
                    label: 'BF16 梯度（2 字节/参数）',
                    ratio: res.mem.gradsGiB / maxBar,
                    valueText: formatGiB(res.mem.gradsGiB),
                  },
                  {
                    key: 'opt',
                    label: 'AdamW FP32 状态（12 字节/参数）',
                    ratio: res.mem.optimizerGiB / maxBar,
                    valueText: formatGiB(res.mem.optimizerGiB),
                  },
                  {
                    key: 'act',
                    label: `前向激活值（B=${microBatch} · S=${seqLen / 1024}K）`,
                    ratio: res.mem.activationsGiB / maxBar,
                    valueText: formatGiB(res.mem.activationsGiB),
                  },
                  {
                    key: 'h100',
                    label: '单张 H100 显存上限',
                    ratio: H100_VRAM_GIB / maxBar,
                    valueText: '80 GiB',
                  },
                ]
          }
        />
      </div>

      <p className="lab-tmem__readout" aria-live="polite">
        {workload === 'inference' ? (
          <>
            纯推理仅加载 <b>{spec.label}</b> 的 BF16 权重需要 <b>{formatGiB(res.mem.weightsGiB)}</b>
            （未含第 3.5 节的 KV 缓存）。切到“混合精度 AdamW
            训练”，立刻能看到权重之外多出的三大块显存开销。
          </>
        ) : (
          <>
            <b>{spec.label}</b> 在混合精度 AdamW 训练中，仅静态状态（权重 + 梯度 + FP32 优化器状态 =
            16 字节/参数）就占 <b>{formatGiB(res.mem.staticStateGiB)}</b>
            ，是纯推理权重的 <b>8 倍</b>；再加上前向激活 <b>{formatGiB(res.mem.activationsGiB)}</b>
            ，总需求达 <b>{formatGiB(res.mem.totalGiB)}</b>。
            {ckptMode === 'none' &&
              ' 试着把“激活重计算”切到选择性重计算或全层检查点，观察激活显存如何大幅回落。'}
            {ckptMode === 'selective' &&
              ' 选择性重计算（或 FlashAttention）消除了随序列长度平方增长的注意力矩阵存储；在常规 2K–8K 短序列下额外计算开销通常仅为数个百分点（约 +6% 参考量级）。'}
            {ckptMode === 'full' &&
              ' 全层激活检查点只保留每层入口输入，大幅压缩激活显存，代价是在反向传播时重跑一遍前向（约多花 33% 计算量）。'}
          </>
        )}
      </p>
    </div>
  );
}
