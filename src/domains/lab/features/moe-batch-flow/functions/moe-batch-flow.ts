export type BatchFlowStep = 'route' | 'dispatch' | 'compute' | 'combine';

export const BATCH_FLOW_STEPS = [
  { key: 'route', label: '1. 路由器选 Top-2' },
  { key: 'dispatch', label: '2. 分组派发（Dispatch）' },
  { key: 'compute', label: '3. 专家批量计算' },
  { key: 'combine', label: '4. 回收合并（Combine）' },
] as const;

export const CAPACITY_MODE_OPTIONS = [
  { key: 'dropless', label: '无丢词（动态分组）' },
  { key: 'cap4', label: '静态容量上限 = 4（观察丢词）' },
] as const;

export const GPU_SPLIT_OPTIONS = [
  { key: 'single', label: '单卡本地（4 专家同卡）' },
  { key: 'ep2', label: '两卡 EP（卡 0 管 E1/E2 · 卡 1 管 E3/E4）' },
] as const;

export function isBatchFlowStep(key: string): key is BatchFlowStep {
  return key === 'route' || key === 'dispatch' || key === 'compute' || key === 'combine';
}

export interface BatchTokenRoute {
  readonly index: number;
  readonly token: string;
  /** 两卡 EP 模式下，该词元最初所在的 GPU（前 4 个在 GPU 0，后 4 个在 GPU 1）。 */
  readonly homeGpu: 0 | 1;
  readonly firstExpert: 1 | 2 | 3 | 4;
  readonly secondExpert: 1 | 2 | 3 | 4;
  readonly firstWeight: number;
  readonly secondWeight: number;
}

/**
 * 6.3 节贯穿全章的 8 词元、4 专家、Top-2 路由教学案例。
 * 各专家命中次数严格为 E1: 6、E2: 5、E3: 3、E4: 2（合计 16 个路由槽位）。
 */
export const BATCH_EIGHT_TOKENS: readonly BatchTokenRoute[] = [
  {
    index: 1,
    token: '我',
    homeGpu: 0,
    firstExpert: 1,
    secondExpert: 2,
    firstWeight: 0.62,
    secondWeight: 0.38,
  },
  {
    index: 2,
    token: '喜欢',
    homeGpu: 0,
    firstExpert: 1,
    secondExpert: 3,
    firstWeight: 0.58,
    secondWeight: 0.42,
  },
  {
    index: 3,
    token: '苹果',
    homeGpu: 0,
    firstExpert: 1,
    secondExpert: 2,
    firstWeight: 0.7,
    secondWeight: 0.3,
  },
  {
    index: 4,
    token: '今天',
    homeGpu: 0,
    firstExpert: 2,
    secondExpert: 3,
    firstWeight: 0.55,
    secondWeight: 0.45,
  },
  {
    index: 5,
    token: '天气',
    homeGpu: 1,
    firstExpert: 2,
    secondExpert: 4,
    firstWeight: 0.65,
    secondWeight: 0.35,
  },
  {
    index: 6,
    token: '很好',
    homeGpu: 1,
    firstExpert: 1,
    secondExpert: 4,
    firstWeight: 0.6,
    secondWeight: 0.4,
  },
  {
    index: 7,
    token: '。',
    homeGpu: 1,
    firstExpert: 1,
    secondExpert: 2,
    firstWeight: 0.52,
    secondWeight: 0.48,
  },
  {
    index: 8,
    token: '<eos>',
    homeGpu: 1,
    firstExpert: 1,
    secondExpert: 3,
    firstWeight: 0.64,
    secondWeight: 0.36,
  },
] as const;

export interface ExpertSlotAssignment {
  readonly tokenIndex: number;
  readonly token: string;
  readonly rank: 1 | 2;
  readonly gateWeight: number;
  readonly homeGpu: 0 | 1;
  readonly targetGpu: 0 | 1;
  readonly crossGpu: boolean;
  readonly dropped: boolean;
}

export interface ExpertBucket {
  readonly expertId: 1 | 2 | 3 | 4;
  readonly ownerGpu: 0 | 1;
  readonly received: readonly ExpertSlotAssignment[];
  readonly keptCount: number;
  readonly droppedCount: number;
}

export interface TokenCombineResult {
  readonly index: number;
  readonly token: string;
  readonly homeGpu: 0 | 1;
  readonly activeBranches: readonly {
    readonly expertId: 1 | 2 | 3 | 4;
    readonly gateWeight: number;
    readonly crossGpu: boolean;
    readonly dropped: boolean;
  }[];
  readonly keptBranches: number;
  readonly droppedBranches: number;
}

export interface MoeBatchSimulation {
  readonly totalTokens: number;
  readonly totalSlots: number;
  readonly capacityLimit: number | null;
  readonly buckets: readonly ExpertBucket[];
  readonly combineRows: readonly TokenCombineResult[];
  readonly totalDroppedSlots: number;
  readonly crossGpuDispatchCount: number;
  readonly maxBucketLoad: number;
  readonly minBucketLoad: number;
}

/** 模拟 8 词元、4 专家、Top-2 在不同容量限制与单卡/两卡 EP 下的完整派发与回收账目。 */
export function simulateMoeBatchFlow(
  capacityLimit: number | null,
  enableTwoGpuEp: boolean,
): MoeBatchSimulation {
  const expertOwner = (id: 1 | 2 | 3 | 4): 0 | 1 => (id <= 2 ? 0 : 1);

  const rawByExpert: Record<1 | 2 | 3 | 4, ExpertSlotAssignment[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
  };

  for (const t of BATCH_EIGHT_TOKENS) {
    const picks: readonly {
      readonly id: 1 | 2 | 3 | 4;
      readonly rank: 1 | 2;
      readonly w: number;
    }[] = [
      { id: t.firstExpert, rank: 1, w: t.firstWeight },
      { id: t.secondExpert, rank: 2, w: t.secondWeight },
    ];
    for (const p of picks) {
      const targetGpu = expertOwner(p.id);
      const bucket = rawByExpert[p.id];
      const dropped = capacityLimit !== null && bucket.length >= capacityLimit;
      bucket.push({
        tokenIndex: t.index,
        token: t.token,
        rank: p.rank,
        gateWeight: p.w,
        homeGpu: t.homeGpu,
        targetGpu,
        crossGpu: enableTwoGpuEp && t.homeGpu !== targetGpu,
        dropped,
      });
    }
  }

  const expertIds: readonly (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];
  const buckets: ExpertBucket[] = expertIds.map((id) => {
    const received = rawByExpert[id];
    const droppedCount = received.filter((s) => s.dropped).length;
    return {
      expertId: id,
      ownerGpu: expertOwner(id),
      received,
      keptCount: received.length - droppedCount,
      droppedCount,
    };
  });

  // 汇总每个词元的两条分支回收状态
  const slotLookup = new Map<string, ExpertSlotAssignment>();
  for (const b of buckets) {
    for (const slot of b.received) {
      slotLookup.set(`${slot.tokenIndex}-${b.expertId}`, slot);
    }
  }

  const combineRows: TokenCombineResult[] = BATCH_EIGHT_TOKENS.map((t) => {
    const s1 = slotLookup.get(`${t.index}-${t.firstExpert}`);
    const s2 = slotLookup.get(`${t.index}-${t.secondExpert}`);
    const branches = [
      {
        expertId: t.firstExpert,
        gateWeight: t.firstWeight,
        crossGpu: s1?.crossGpu ?? false,
        dropped: s1?.dropped ?? false,
      },
      {
        expertId: t.secondExpert,
        gateWeight: t.secondWeight,
        crossGpu: s2?.crossGpu ?? false,
        dropped: s2?.dropped ?? false,
      },
    ];
    const droppedBranches = branches.filter((b) => b.dropped).length;
    return {
      index: t.index,
      token: t.token,
      homeGpu: t.homeGpu,
      activeBranches: branches,
      keptBranches: branches.length - droppedBranches,
      droppedBranches,
    };
  });

  const totalDroppedSlots = buckets.reduce((acc, b) => acc + b.droppedCount, 0);
  const crossGpuDispatchCount = buckets.reduce(
    (acc, b) => acc + b.received.filter((s) => s.crossGpu && !s.dropped).length,
    0,
  );
  const loads = buckets.map((b) => b.received.length);

  return {
    totalTokens: BATCH_EIGHT_TOKENS.length,
    totalSlots: BATCH_EIGHT_TOKENS.length * 2,
    capacityLimit,
    buckets,
    combineRows,
    totalDroppedSlots,
    crossGpuDispatchCount,
    maxBucketLoad: Math.max(...loads),
    minBucketLoad: Math.min(...loads),
  };
}
