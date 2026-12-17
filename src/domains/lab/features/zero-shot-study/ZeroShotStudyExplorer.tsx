import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import {
  ARCHITECTURES,
  BAR_FULL_SCORE,
  BENCHMARKS,
  best,
  cell,
  describeComparison,
  isBenchmark,
  isStage,
  OBJECTIVES,
  RANDOM_BASELINE,
  STAGES,
  type Benchmark,
  type Stage,
} from './functions/zero-shot-study';
import './ZeroShotStudyExplorer.css';

/** Wang 等（2022）的三种结构 × 两类出题方式：切换“考之前做到哪一步”，看最好的格子换到哪里。 */
export function ZeroShotStudyExplorer() {
  const [stage, setStage] = useState<Stage>('pretrained');
  const [benchmark, setBenchmark] = useState<Benchmark>('eai');
  const top = best(stage, benchmark);

  return (
    <div className="lab-zs">
      <div className="lab-zs__controls">
        <ToggleGroup
          aria-label="考之前做到哪一步"
          options={STAGES.map((s) => ({ key: s.key, label: s.name }))}
          value={stage}
          onChange={(key) => {
            if (isStage(key)) setStage(key);
          }}
        />
        <ToggleGroup
          aria-label="用哪一套评测"
          options={BENCHMARKS.map((b) => ({ key: b.key, label: b.name }))}
          value={benchmark}
          onChange={(key) => {
            if (isBenchmark(key)) setBenchmark(key);
          }}
        />
      </div>

      <table className="lab-zs__table">
        <thead>
          <tr>
            <th scope="col">结构</th>
            {OBJECTIVES.map((o) => (
              <th key={o.key} scope="col">
                {o.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ARCHITECTURES.map((a) => (
            <tr key={a.key}>
              <th scope="row">{a.name}</th>
              {OBJECTIVES.map((o) => {
                const c = cell(stage, benchmark, a.key, o.key);
                const isBest = c.architecture === top.architecture && c.objective === top.objective;
                return (
                  <td key={o.key} className="lab-zs__cell" data-best={isBest ? '' : undefined}>
                    {c.text === undefined ? (
                      <span className="lab-zs__untested">没有测</span>
                    ) : (
                      <span className="lab-zs__score">
                        <span className="lab-zs__value">
                          {c.text}
                          {isBest ? <span className="lab-zs__badge">最好</span> : null}
                        </span>
                        <span className="lab-zs__track" aria-hidden="true">
                          <span className="lab-zs__fill" style={{ width: `${c.bar * 100}%` }} />
                        </span>
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <p className="lab-zs__legend">
        分数是零样本的平均正确率（%）。条从随机猜的分数（{RANDOM_BASELINE[benchmark]}
        ）画起，{BAR_FULL_SCORE} 分为满格。
      </p>

      <p className="lab-zs__readout" aria-live="polite">
        {describeComparison(stage, benchmark)}
      </p>
    </div>
  );
}
