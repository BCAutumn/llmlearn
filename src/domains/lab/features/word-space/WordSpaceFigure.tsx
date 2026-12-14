import { clusterCenter } from '../../shared/word-plane/cluster-geometry';
import { WordPlane } from '../../shared/word-plane/WordPlane';
import { AMBIGUOUS_WORD, WORD_CLUSTERS } from '../../shared/word-plane/word-positions';

// “苹果”到水果、电子产品两团中心的虚线，表示它两头都沾
const LINKED = WORD_CLUSTERS.filter((c) => c.name === '水果' || c.name === '电子产品');
const DESCRIPTION = `示意图：${WORD_CLUSTERS.map(
  (c) => `${c.name}（${c.words.map((w) => w.word).join('、')}）`,
).join('、')}各自聚成一团，“${AMBIGUOUS_WORD.word}”夹在水果和电子产品两团中间。`;

/** 嵌入空间里夹在两团之间的“苹果”。没有交互，由 WordSpace.astro 在构建期渲染成静态 SVG。 */
export function WordSpaceFigure() {
  return (
    <WordPlane
      clusters={WORD_CLUSTERS}
      aria-label={DESCRIPTION}
      overlay={(toSvg) => {
        const focus = toSvg(AMBIGUOUS_WORD);
        return (
          <>
            {LINKED.map((cluster) => {
              const c = toSvg(clusterCenter(cluster));
              return (
                <line
                  key={cluster.name}
                  className="lab-wp__link"
                  x1={focus.x}
                  y1={focus.y}
                  x2={c.x}
                  y2={c.y}
                />
              );
            })}
            <circle className="lab-wp__focus" cx={focus.x} cy={focus.y} r={6} />
            <text className="lab-wp__focus-word" x={focus.x} y={focus.y + 24} textAnchor="middle">
              {AMBIGUOUS_WORD.word}
            </text>
          </>
        );
      }}
    />
  );
}
