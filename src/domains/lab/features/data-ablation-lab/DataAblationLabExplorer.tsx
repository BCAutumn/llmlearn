import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import {
  BUDGET_MODES,
  describeAblationChoice,
  isBudgetMode,
  isTargetGoal,
  recommendedRunForGoal,
  TARGET_GOALS,
  visibleRuns,
  type BudgetMode,
  type TargetGoal,
} from './functions/data-ablation-lab';
import './DataAblationLabExplorer.css';

/** 数据效果对照实验台：比较控制变量下的多维指标权衡，以及预算未对齐时的假结论陷阱。 */
export function DataAblationLabExplorer() {
  const [goal, setGoal] = useState<TargetGoal>('balanced');
  const [budgetMode, setBudgetMode] = useState<BudgetMode>('fair');

  const runs = visibleRuns(budgetMode);
  const recommended = recommendedRunForGoal(goal);

  return (
    <div className="lab-dab">
      <div className="lab-dab__controls">
        <ToggleGroup
          aria-label="选择目标应用场景"
          options={TARGET_GOALS}
          value={goal}
          onChange={(key) => {
            if (isTargetGoal(key)) setGoal(key);
          }}
        />
        <ToggleGroup
          aria-label="选择是否严格控制训练预算"
          options={BUDGET_MODES}
          value={budgetMode}
          onChange={(key) => {
            if (isBudgetMode(key)) setBudgetMode(key);
          }}
        />
      </div>

      <div className="lab-dab__table-wrap">
        <table className="lab-dab__table">
          <thead>
            <tr>
              <th>实验</th>
              <th>数据处理方案</th>
              <th className="lab-dab__num">训练词元</th>
              <th className="lab-dab__num">验证损失 ↓</th>
              <th className="lab-dab__num">数学 ↑</th>
              <th className="lab-dab__num">中文阅读 ↑</th>
              <th className="lab-dab__num">对话流畅 ↑</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((run) => {
              const isRec = run.key === recommended.key;
              return (
                <tr
                  key={run.key}
                  className={
                    run.confounded ? 'lab-dab__row--warn' : isRec ? 'lab-dab__row--pick' : undefined
                  }
                >
                  <td>
                    <b>{run.name}</b>
                    {isRec && <span className="lab-dab__tag">匹配目标</span>}
                  </td>
                  <td>{run.pipeline}</td>
                  <td className="lab-dab__num">{run.tokensB * 10} 亿</td>
                  <td className="lab-dab__num">{formatNumber(run.valLoss, 2)}</td>
                  <td className="lab-dab__num">{run.mathAcc}%</td>
                  <td className="lab-dab__num">{run.zhReadAcc}%</td>
                  <td className="lab-dab__num">{run.chatScore}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="lab-dab__readout" aria-live="polite">
        {describeAblationChoice(goal, budgetMode)}
      </p>
    </div>
  );
}
