import type { Point } from '../../../../design-system/viz/geometry';
import { CLUSTER_RX, CLUSTER_RY, type WordCluster } from './word-positions';

/** 一团词的中心：各个词坐标的平均。 */
export function clusterCenter(cluster: WordCluster): Point {
  const n = cluster.words.length;
  if (n === 0) throw new Error(`“${cluster.name}”这一团没有词`);
  return {
    x: cluster.words.reduce((sum, w) => sum + w.x, 0) / n,
    y: cluster.words.reduce((sum, w) => sum + w.y, 0) / n,
  };
}

/** 点是否落在这一团画出来的椭圆里。测试用它确认“苹果”确实被推进了正确的一团。 */
export function isInsideCluster(point: Point, cluster: WordCluster): boolean {
  const c = clusterCenter(cluster);
  const dx = (point.x - c.x) / CLUSTER_RX;
  const dy = (point.y - c.y) / CLUSTER_RY;
  return dx * dx + dy * dy <= 1;
}
