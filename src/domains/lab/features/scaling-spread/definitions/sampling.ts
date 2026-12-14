/**
 * “为什么要除以 √dₖ”实验的设置。随机向量按论文 §3.2.1 脚注的假设生成：
 * q、k 的每个分量都是独立的、均值 0、方差 1 的随机数。
 */

/** 滑块可选的 dₖ。按 2 的幂排列，能一眼看出“维度翻 4 倍，标准差翻 2 倍”。 */
export const DK_OPTIONS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512] as const;
/** 论文每个头的 dₖ。 */
export const PAPER_DK = 64;

/** 画分布用的点积个数。 */
export const SAMPLE_COUNT = 2000;
/** 一个查询对多少个键做 softmax。 */
export const KEY_COUNT = 8;
/** 单个查询的结果随机性很大，另取这么多个查询求平均，读数才稳定。 */
export const TRIAL_COUNT = 200;

/** 直方图横轴固定在 −HIST_RANGE 到 HIST_RANGE，分布变宽时读者能直接看到它“散开”。 */
export const HIST_RANGE = 48;
export const BIN_WIDTH = 1;

export const INITIAL_SEED = 2017;
