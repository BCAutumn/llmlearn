/**
 * 侧栏里的卡片浏览记录：在卡片里点相邻概念会“前进”，返回按钮回到上一张。
 * 从正文里点术语则重新开始一段记录——读者换了话题，旧的返回路径没有意义。
 */
export type CardHistory = readonly string[];

export function startHistory(id: string): CardHistory {
  return [id];
}

export function advanceHistory(history: CardHistory, id: string): CardHistory {
  return history.at(-1) === id ? history : [...history, id];
}

export function backHistory(history: CardHistory): CardHistory {
  return history.length > 1 ? history.slice(0, -1) : history;
}
