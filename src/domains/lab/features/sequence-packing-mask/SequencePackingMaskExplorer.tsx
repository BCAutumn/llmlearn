import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent } from '../../../../design-system/viz/format';
import {
  canAttendInPacking,
  effectiveUtilization,
  isPackingMode,
  lossTargetForSlot,
  PACKING_MODES,
  tokensForMode,
  type PackingMode,
} from './functions/sequence-packing-mask';
import './SequencePackingMaskExplorer.css';

/** 文档打包与注意力隔离掩码交互实验：对照文档隔离掩码、普通因果掩码与单篇补齐三种方案。 */
export function SequencePackingMaskExplorer() {
  const [mode, setMode] = useState<PackingMode>('packed-isolated');
  const [row, setRow] = useState(4); // 默认选中第 5 位“今天”，最直观体现跨文档隔离

  const slots = tokensForMode(mode);
  const n = slots.length;
  const activeSlot = slots[row] ?? slots[0];
  const seenTokens = slots
    .filter((_, col) => canAttendInPacking(mode, row, col))
    .map((s) => s.token);
  const lossInfo = lossTargetForSlot(mode, row);
  const util = effectiveUtilization(mode);

  return (
    <div className="lab-spm">
      <div className="lab-spm__controls">
        <ToggleGroup
          aria-label="选择文档打包与掩码方案"
          options={PACKING_MODES}
          value={mode}
          onChange={(key) => {
            if (isPackingMode(key)) setMode(key);
          }}
        />
        <div className="lab-spm__meta" aria-live="polite">
          <span>
            窗口长度：<b>{n}</b> 个位置
          </span>
          <span>
            有效词元利用率：<b>{formatPercent(util, 0)}</b>
          </span>
        </div>
      </div>

      <div className="lab-spm__scroll">
        <div
          className="lab-spm__grid"
          role="table"
          aria-label="文档拼接后的注意力可见性矩阵：每行是当前正在计算的词元，每列是被看到的词元"
          style={{ '--n': n }}
        >
          <div role="row" className="lab-spm__band-row">
            <span className="lab-spm__corner" aria-hidden="true" />
            <span
              className="lab-spm__band"
              role="columnheader"
              style={{ gridColumn: '2 / span 4' }}
            >
              文档 A
            </span>
            <span
              className={`lab-spm__band${mode === 'padded' ? ' lab-spm__band--pad' : ''}`}
              role="columnheader"
              style={{ gridColumn: '6 / span 4' }}
            >
              {mode === 'padded' ? '填充空位' : '文档 B'}
            </span>
          </div>

          <div role="row" className="lab-spm__head-row">
            <span className="lab-spm__corner" aria-hidden="true" />
            {slots.map((slot) => (
              <span
                key={slot.index}
                role="columnheader"
                className="lab-spm__col"
                data-doc={slot.docId}
              >
                {slot.token}
              </span>
            ))}
          </div>

          {slots.map((slot) => (
            <div
              key={slot.index}
              role="row"
              className="lab-spm__row"
              data-on={slot.index === row || undefined}
            >
              <span role="rowheader" className="lab-spm__rowhead">
                <button
                  type="button"
                  className="lab-spm__rowbtn"
                  aria-pressed={slot.index === row}
                  aria-label={`看第 ${slot.index + 1} 位：${slot.token}`}
                  onClick={() => setRow(slot.index)}
                >
                  {slot.index + 1}. {slot.token}
                </button>
              </span>
              {slots.map((colSlot) => {
                const seen = canAttendInPacking(mode, slot.index, colSlot.index);
                return (
                  <span
                    key={colSlot.index}
                    role="cell"
                    className="lab-spm__cell"
                    data-seen={seen}
                    aria-label={seen ? '看得见' : '看不见'}
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse') setRow(slot.index);
                    }}
                    onClick={() => setRow(slot.index)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <p className="lab-spm__legend">
        <span className="lab-spm__legend-item">
          <span className="lab-spm__key" data-seen="true" aria-hidden="true" />
          看得见（参与注意力）
        </span>
        <span className="lab-spm__legend-item">
          <span className="lab-spm__key" data-seen="false" aria-hidden="true" />
          遮蔽（注意力分数设成 −∞）
        </span>
      </p>

      {activeSlot !== undefined && (
        <p className="lab-spm__readout" aria-live="polite">
          第 <b>{activeSlot.index + 1}</b> 位 <b>「{activeSlot.token}」</b>：
          {seenTokens.length === 0
            ? '不参与注意力计算（填充占位符）。'
            : `看得见 ${seenTokens.join('、')}（共 ${seenTokens.length} 个词元）。`}{' '}
          {lossInfo.reason}
        </p>
      )}
    </div>
  );
}
