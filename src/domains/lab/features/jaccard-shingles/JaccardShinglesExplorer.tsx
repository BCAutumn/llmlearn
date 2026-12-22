import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { compareTextJaccard, lshHitProbability } from '../../shared/math/minhash-lsh';
import { DOC_PAIR_PRESETS, presetByKey } from './functions/jaccard-shingles';
import './JaccardShinglesExplorer.css';

/** n-gram 切块、杰卡德相似度与默认 LSH 命中概率联动演示。 */
export function JaccardShinglesExplorer() {
  const [presetKey, setPresetKey] = useState<string>(DOC_PAIR_PRESETS[0].key);
  const [n, setN] = useState(2);

  const preset = presetByKey(presetKey);
  const res = compareTextJaccard(preset.textA, preset.textB, n);
  const sharedSet = new Set(res.shared);
  const pDefaultLsh = lshHitProbability(res.similarity, 14, 8);

  return (
    <div className="lab-jac">
      <div className="lab-jac__controls">
        <ToggleGroup
          aria-label="选择一对示意文档"
          options={DOC_PAIR_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
          value={preset.key}
          onChange={setPresetKey}
        />
        <Slider
          label="切片长度 n"
          labelWidth="5.5em"
          min={2}
          max={5}
          step={1}
          value={n}
          valueText={`${n}-gram`}
          onChange={setN}
        />
      </div>

      <div className="lab-jac__docs">
        <div className="lab-jac__doc">
          <div className="lab-jac__doc-title">{preset.titleA}</div>
          <p className="lab-jac__doc-text">{preset.textA}</p>
          <div className="lab-jac__pills" aria-label={`${preset.titleA} 切出的 ${n}-gram 集合`}>
            {res.shinglesA.map((s) => (
              <span
                key={`a-${s}`}
                className={`lab-jac__pill${sharedSet.has(s) ? ' lab-jac__pill--shared' : ''}`}
              >
                {s}
              </span>
            ))}
          </div>
        </div>

        <div className="lab-jac__doc">
          <div className="lab-jac__doc-title">{preset.titleB}</div>
          <p className="lab-jac__doc-text">{preset.textB}</p>
          <div className="lab-jac__pills" aria-label={`${preset.titleB} 切出的 ${n}-gram 集合`}>
            {res.shinglesB.map((s) => (
              <span
                key={`b-${s}`}
                className={`lab-jac__pill${sharedSet.has(s) ? ' lab-jac__pill--shared' : ''}`}
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="lab-jac__formula" aria-live="polite">
        <span>
          交集 |A ∩ B| = <b>{res.intersectionSize}</b>
        </span>
        <span>
          并集 |A ∪ B| = <b>{res.unionSize}</b>
        </span>
        <span>
          杰卡德相似度 J ={' '}
          <b>
            {res.intersectionSize} / {res.unionSize} = {formatNumber(res.similarity, 2)}（
            {formatPercent(res.similarity, 0)}）
          </b>
        </span>
        <span>
          14×8 LSH 命中率：<b>{formatPercent(pDefaultLsh, 1)}</b>
        </span>
      </div>

      <p className="lab-jac__readout">{preset.describe(n, res.similarity)}</p>
    </div>
  );
}
