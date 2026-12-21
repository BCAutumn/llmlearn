import './RnnVsTransformerFigure.css';

const TOKENS = ['词 1', '词 2', '词 3', '词 4', '词 5'] as const;
const XS = [72, 166, 260, 354, 448] as const;

const DESCRIPTION =
  '循环神经网络与 Transformer 的信息传递方式对比。上方循环神经网络按顺序把词 1 依次传给词 2、词 3、词 4、词 5，必须等前一步算完才能算下一步，开头的信息要传 4 次才到结尾；下方 Transformer 的自注意力让 5 个词一步直接互相连接，任意两个词相隔只需 1 步，全部位置可以同时计算。';

/** 2.1 节概念引导图：RNN 串行传递 vs Transformer 一步直连并行。静态 SVG，无交互。 */
export function RnnVsTransformerFigure() {
  const rnnY = 64;
  const attnY = 198;
  const boxW = 64;
  const boxH = 32;

  return (
    <svg className="lab-rvt" viewBox="0 0 520 262" role="img" aria-label={DESCRIPTION}>
      <defs>
        <marker
          id="lab-rvt-arrow"
          viewBox="0 0 10 10"
          refX={8.5}
          refY={5}
          markerWidth={6}
          markerHeight={6}
          orient="auto-start-reverse"
        >
          <path className="lab-rvt__head" d="M0 0L10 5L0 10z" />
        </marker>
      </defs>

      {/* 上半部分：RNN 串行传递 */}
      <text className="lab-rvt__title" x={20} y={24}>
        循环神经网络（RNN）：一个词接一个词按顺序算
      </text>
      {XS.slice(0, -1).map((x, i) => {
        const nextX = XS[i + 1] ?? x;
        return (
          <line
            key={x}
            className="lab-rvt__seq"
            x1={x + boxW / 2 + 2}
            y1={rnnY}
            x2={nextX - boxW / 2 - 4}
            y2={rnnY}
            markerEnd="url(#lab-rvt-arrow)"
          />
        );
      })}
      {TOKENS.map((label, i) => {
        const x = XS[i] ?? 0;
        return (
          <g key={`rnn-${label}`}>
            <rect
              className="lab-rvt__box"
              x={x - boxW / 2}
              y={rnnY - boxH / 2}
              width={boxW}
              height={boxH}
              rx={5}
            />
            <text className="lab-rvt__token" x={x} y={rnnY + 5} textAnchor="middle">
              {label}
            </text>
          </g>
        );
      })}
      <text className="lab-rvt__note" x={260} y={106} textAnchor="middle">
        必须依次等待前一步完成；词 1 的信息要经过 4 次传递才能到达词 5
      </text>

      <line className="lab-rvt__divider" x1={20} y1={124} x2={500} y2={124} />

      {/* 下半部分：Transformer 自注意力一步直连 */}
      <text className="lab-rvt__title" x={20} y={150}>
        Transformer（自注意力）：所有位置一步直接相连，同时计算
      </text>
      {/* 画出所有两两弧线，重点加粗词 1 到词 5 的直连弧线 */}
      {XS.map((x1, i) =>
        XS.slice(i + 1).map((x2, offset) => {
          const j = i + 1 + offset;
          const span = j - i;
          const midX = (x1 + x2) / 2;
          const lift = 18 + span * 11;
          const yTop = attnY - boxH / 2;
          const isLong = i === 0 && j === XS.length - 1;
          return (
            <path
              key={`${i}-${j}`}
              className={isLong ? 'lab-rvt__arc lab-rvt__arc--emph' : 'lab-rvt__arc'}
              d={`M${x1} ${yTop} Q${midX} ${yTop - lift} ${x2} ${yTop}`}
            />
          );
        }),
      )}
      {TOKENS.map((label, i) => {
        const x = XS[i] ?? 0;
        return (
          <g key={`tr-${label}`}>
            <rect
              className="lab-rvt__box lab-rvt__box--emph"
              x={x - boxW / 2}
              y={attnY - boxH / 2}
              width={boxW}
              height={boxH}
              rx={5}
            />
            <text className="lab-rvt__token" x={x} y={attnY + 5} textAnchor="middle">
              {label}
            </text>
          </g>
        );
      })}
      <text className="lab-rvt__note" x={260} y={244} textAnchor="middle">
        5 个位置同时计算；词 1 和词 5 只需 1 步就能直接看到彼此
      </text>
    </svg>
  );
}
