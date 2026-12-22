import { useMemo, useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  buildConvergenceSeries,
  isMinHashTab,
  MANUAL_PERMUTATIONS,
  MINHASH_SEEDS,
  MINHASH_TABS,
  SET_A,
  SET_B,
  TRIAL_COUNTS,
  TRUE_JACCARD,
  type MinHashTab,
} from './functions/minhash-demo';
import './MinHashDemoExplorer.css';

/** MinHash 手算 4 次排列示意 + 10/100/1,000 次随机排列收敛实验。 */
export function MinHashDemoExplorer() {
  const [tab, setTab] = useState<MinHashTab>('manual');
  const [countKey, setCountKey] = useState<string>('100');
  const [seedKey, setSeedKey] = useState<string>(MINHASH_SEEDS[0].key);

  const trialPreset = TRIAL_COUNTS.find((c) => c.key === countKey) ?? TRIAL_COUNTS[1];
  const seedPreset = MINHASH_SEEDS.find((s) => s.key === seedKey) ?? MINHASH_SEEDS[0];

  const sim = useMemo(
    () => buildConvergenceSeries(trialPreset.count, seedPreset.seed),
    [trialPreset.count, seedPreset.seed],
  );

  const xTicks =
    trialPreset.count === 10
      ? [1, 3, 5, 7, 10]
      : trialPreset.count === 100
        ? [1, 25, 50, 75, 100]
        : [1, 250, 500, 750, 1000];

  return (
    <div className="lab-mhd">
      <div className="lab-mhd__sets">
        <span>集合 A = &#123;{SET_A.join('，')}&#125;</span>
        <span>集合 B = &#123;{SET_B.join('，')}&#125;</span>
        <span>
          真实杰卡德相似度 J(A, B) = <b>2 / 4 = 0.50</b>
        </span>
      </div>

      <ToggleGroup
        aria-label="切换 MinHash 演示模式"
        options={MINHASH_TABS}
        value={tab}
        onChange={(key) => {
          if (isMinHashTab(key)) setTab(key);
        }}
      />

      {tab === 'manual' ? (
        <>
          <div className="lab-mhd__table-wrap">
            <table className="lab-mhd__table">
              <thead>
                <tr>
                  <th>随机顺序（并集 4 个元素）</th>
                  <th>A 中最靠前</th>
                  <th>B 中最靠前</th>
                  <th>是否相同</th>
                </tr>
              </thead>
              <tbody>
                {MANUAL_PERMUTATIONS.map((row, idx) => (
                  <tr key={idx}>
                    <td>{row.order.join('、')}</td>
                    <td>{row.firstA}</td>
                    <td>{row.firstB}</td>
                    <td className={row.matched ? 'lab-mhd__yes' : 'lab-mhd__no'}>
                      {row.matched ? '是' : '否'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="lab-mhd__readout" aria-live="polite">
            这 4 次刻意挑选的示意排列里，共有 <b>2 次相同</b>（命中率 <b>2 / 4 = 0.50</b>
            ）。原因很直接：在并集 A ∪ B 的 4 个元素里，随便洗牌后排在第一位的那个元素，恰好落在交集
            A ∩ B（香蕉、葡萄）里的概率就是 <b>2 / 4 = 0.50</b>。注意实际做 4
            次随机实验会有明显波动，切到“多次随机排列收敛”看试验次数增大后的效果。
          </p>
        </>
      ) : (
        <>
          <div className="lab-mhd__controls">
            <ToggleGroup
              aria-label="选择随机排列次数"
              options={TRIAL_COUNTS.map((c) => ({ key: c.key, label: c.label }))}
              value={trialPreset.key}
              onChange={setCountKey}
            />
            <ToggleGroup
              aria-label="切换随机种子"
              options={MINHASH_SEEDS.map((s) => ({ key: s.key, label: s.label }))}
              value={seedPreset.key}
              onChange={setSeedKey}
            />
          </div>

          <LinePlot
            aria-label={`经过 ${trialPreset.count} 次随机排列，MinHash 估计值随试验次数收敛到 0.50 的曲线`}
            height={220}
            marginLeft={46}
            x={{
              domain: [1, trialPreset.count],
              ticks: xTicks,
              format: (v) => `${Math.round(v)}`,
              label: '随机排列次数 k',
            }}
            y={{
              domain: [0, 1],
              ticks: [0, 0.25, 0.5, 0.75, 1],
              format: (v) => formatNumber(v, 2),
              label: 'MinHash 估计相似度',
            }}
            series={[
              {
                key: 'true-j',
                points: [
                  { x: 1, y: TRUE_JACCARD },
                  { x: trialPreset.count, y: TRUE_JACCARD },
                ],
                variant: 'reference',
                label: {
                  text: '真实 J = 0.50',
                  at: { x: trialPreset.count * 0.78, y: TRUE_JACCARD },
                  placement: 'above',
                },
              },
              {
                key: 'est',
                points: sim.points,
                variant: 'main',
                label: {
                  text: '累计估计',
                  at: {
                    x: Math.max(1, Math.round(trialPreset.count * 0.35)),
                    y: sim.points[Math.floor(sim.points.length * 0.35)]?.y ?? 0.5,
                  },
                  placement: 'below',
                },
              },
            ]}
            markers={[
              {
                key: 'end',
                point: { x: sim.finalPoint.trial, y: sim.finalPoint.estimate },
                emphasis: 'strong',
                label: formatNumber(sim.finalPoint.estimate, 3),
                placement: ['above', 'left', 'below'],
                guides: true,
              },
            ]}
          />

          <p className="lab-mhd__readout" aria-live="polite">
            {seedPreset.label} 执行 <b>{sim.finalPoint.trial}</b> 次随机排列，共有{' '}
            <b>{sim.finalPoint.matches}</b> 次最靠前元素相同，MinHash 估计值为{' '}
            <b>{formatNumber(sim.finalPoint.estimate, 3)}</b>（与真实值 0.500 的绝对误差为{' '}
            <b>{formatPercent(Math.abs(sim.finalPoint.estimate - TRUE_JACCARD), 1)}</b>
            ）。10 次排列时不同种子结果起伏很大；增加到 100 次（接近 FineWeb 使用的 112 个哈希）与
            1,000 次后，估计值逐渐稳定贴近真实相似度。
          </p>
        </>
      )}
    </div>
  );
}
