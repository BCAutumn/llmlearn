/**
 * 正文作者可以直接在 MDX 里使用的组件（不需要写 import）。
 * 这是作者与代码之间的“词汇表”：新增组件时在这里登记，并在 docs/content-guide.md 里写明用法。
 */
import Callout from '../../design-system/components/Callout.astro';
import Figure from '../../design-system/components/Figure.astro';
import Sidenote from '../../design-system/components/Sidenote.astro';
import Table from '../../design-system/components/Table.astro';
import Quiz from '../../domains/curriculum/features/quiz/Quiz.astro';
import AttentionKinds from '../../domains/lab/features/attention-kinds/AttentionKinds.astro';
import AttentionSteps from '../../domains/lab/features/attention-steps/AttentionSteps.astro';
import ContextMix from '../../domains/lab/features/context-mix/ContextMix.astro';
import DotProduct from '../../domains/lab/features/dot-product/DotProduct.astro';
import EncoderLayer from '../../domains/lab/features/encoder-layer/EncoderLayer.astro';
import FeedForward from '../../domains/lab/features/feed-forward/FeedForward.astro';
import GradientDescent from '../../domains/lab/features/gradient-descent/GradientDescent.astro';
import LabelSmoothing from '../../domains/lab/features/label-smoothing/LabelSmoothing.astro';
import Bleu from '../../domains/lab/features/bleu/Bleu.astro';
import TranslationResults from '../../domains/lab/features/translation-results/TranslationResults.astro';
import LayerComplexity from '../../domains/lab/features/layer-complexity/LayerComplexity.astro';
import Ablations from '../../domains/lab/features/ablations/Ablations.astro';
import LayerNorm from '../../domains/lab/features/layer-norm/LayerNorm.astro';
import LossCurve from '../../domains/lab/features/loss-curve/LossCurve.astro';
import LrSchedule from '../../domains/lab/features/lr-schedule/LrSchedule.astro';
import MaskConsistency from '../../domains/lab/features/mask-consistency/MaskConsistency.astro';
import MaskPatterns from '../../domains/lab/features/mask-patterns/MaskPatterns.astro';
import MatrixMultiply from '../../domains/lab/features/matrix-multiply/MatrixMultiply.astro';
import MultiHead from '../../domains/lab/features/multi-head/MultiHead.astro';
import OrderBlind from '../../domains/lab/features/order-blind/OrderBlind.astro';
import OutputLayer from '../../domains/lab/features/output-layer/OutputLayer.astro';
import PositionClock from '../../domains/lab/features/position-clock/PositionClock.astro';
import PositionHeatmap from '../../domains/lab/features/position-heatmap/PositionHeatmap.astro';
import PretrainingTasks from '../../domains/lab/features/pretraining-tasks/PretrainingTasks.astro';
import InContextLearning from '../../domains/lab/features/in-context-learning/InContextLearning.astro';
import ZeroShotStudy from '../../domains/lab/features/zero-shot-study/ZeroShotStudy.astro';
import ChatReuse from '../../domains/lab/features/chat-reuse/ChatReuse.astro';
import RopeRotation from '../../domains/lab/features/rope-rotation/RopeRotation.astro';
import RopeDecay from '../../domains/lab/features/rope-decay/RopeDecay.astro';
import ContextExtension from '../../domains/lab/features/context-extension/ContextExtension.astro';
import NormCompare from '../../domains/lab/features/norm-compare/NormCompare.astro';
import NormPlacement from '../../domains/lab/features/norm-placement/NormPlacement.astro';
import SwigluGate from '../../domains/lab/features/swiglu-gate/SwigluGate.astro';
import GqaGrouping from '../../domains/lab/features/gqa-grouping/GqaGrouping.astro';
import KvCacheGrowth from '../../domains/lab/features/kv-cache-growth/KvCacheGrowth.astro';
import ParamBreakdown from '../../domains/lab/features/param-breakdown/ParamBreakdown.astro';
import ModelSizer from '../../domains/lab/features/model-sizer/ModelSizer.astro';
import DataScaleTimeline from '../../domains/lab/features/data-scale-timeline/DataScaleTimeline.astro';
import WebCleaningFunnel from '../../domains/lab/features/web-cleaning-funnel/WebCleaningFunnel.astro';
import JaccardShingles from '../../domains/lab/features/jaccard-shingles/JaccardShingles.astro';
import LshCurve from '../../domains/lab/features/lsh-curve/LshCurve.astro';
import QualityFilterPlayground from '../../domains/lab/features/quality-filter-playground/QualityFilterPlayground.astro';
import MixAndEpochs from '../../domains/lab/features/mix-and-epochs/MixAndEpochs.astro';
import BpeStepThrough from '../../domains/lab/features/bpe-step-through/BpeStepThrough.astro';
import TokenizerFertility from '../../domains/lab/features/tokenizer-fertility/TokenizerFertility.astro';
import ContaminationDetector from '../../domains/lab/features/contamination-detector/ContaminationDetector.astro';
import ModelCollapseSim from '../../domains/lab/features/model-collapse-sim/ModelCollapseSim.astro';
import MinHashDemo from '../../domains/lab/features/minhash-demo/MinHashDemo.astro';
import DataAblationLab from '../../domains/lab/features/data-ablation-lab/DataAblationLab.astro';
import SequencePackingMask from '../../domains/lab/features/sequence-packing-mask/SequencePackingMask.astro';
import CompressionPredictor from '../../domains/lab/features/compression-predictor/CompressionPredictor.astro';
import TrainingStepWalkthrough from '../../domains/lab/features/training-step-walkthrough/TrainingStepWalkthrough.astro';
import ScalingLawExplorer from '../../domains/lab/features/scaling-law-explorer/ScalingLawExplorer.astro';
import ComputeBudgetCalc from '../../domains/lab/features/compute-budget-calc/ComputeBudgetCalc.astro';
import TrainingMemoryBreakdown from '../../domains/lab/features/training-memory-breakdown/TrainingMemoryBreakdown.astro';
import ParallelismExplorer from '../../domains/lab/features/parallelism-explorer/ParallelismExplorer.astro';
import PipelineBubbleSim from '../../domains/lab/features/pipeline-bubble-sim/PipelineBubbleSim.astro';
import FloatPrecisionLab from '../../domains/lab/features/float-precision-lab/FloatPrecisionLab.astro';
import ClusterFaultSim from '../../domains/lab/features/cluster-fault-sim/ClusterFaultSim.astro';
import LrScheduleAndClipLab from '../../domains/lab/features/lr-schedule-and-clip/LrScheduleAndClipLab.astro';
import BatchNoiseTradeoff from '../../domains/lab/features/batch-noise-tradeoff/BatchNoiseTradeoff.astro';
import ContextParallelLab from '../../domains/lab/features/context-parallel-lab/ContextParallelLab.astro';
import MoeParamAnatomy from '../../domains/lab/features/moe-param-anatomy/MoeParamAnatomy.astro';
import MoeRouterStepper from '../../domains/lab/features/moe-router-stepper/MoeRouterStepper.astro';
import MoeBatchFlow from '../../domains/lab/features/moe-batch-flow/MoeBatchFlow.astro';
import LoadBalanceLab from '../../domains/lab/features/load-balance-lab/LoadBalanceLab.astro';
import FineGrainedCombinatorics from '../../domains/lab/features/fine-grained-combinatorics/FineGrainedCombinatorics.astro';
import MoeSystemCostLab from '../../domains/lab/features/moe-system-cost-lab/MoeSystemCostLab.astro';
import MoeTradeoffWorkbench from '../../domains/lab/features/moe-tradeoff-workbench/MoeTradeoffWorkbench.astro';
import BaseVsInstructLab from '../../domains/lab/features/base-vs-instruct-lab/BaseVsInstructLab.astro';
import ChatTemplateInspector from '../../domains/lab/features/chat-template-inspector/ChatTemplateInspector.astro';
import SftDataRecipeLab from '../../domains/lab/features/sft-data-recipe-lab/SftDataRecipeLab.astro';
import LoraRankLab from '../../domains/lab/features/lora-rank-lab/LoraRankLab.astro';
import QloraMemoryLab from '../../domains/lab/features/qlora-memory-lab/QloraMemoryLab.astro';
import SftTradeoffLab from '../../domains/lab/features/sft-tradeoff-lab/SftTradeoffLab.astro';
import PreferenceAnnotationLab from '../../domains/lab/features/preference-annotation-lab/PreferenceAnnotationLab.astro';
import RewardModelLab from '../../domains/lab/features/reward-model-lab/RewardModelLab.astro';
import PpoPolicyLab from '../../domains/lab/features/ppo-policy-lab/PpoPolicyLab.astro';
import DpoDynamicsLab from '../../domains/lab/features/dpo-dynamics-lab/DpoDynamicsLab.astro';
import RewardHackingLab from '../../domains/lab/features/reward-hacking-lab/RewardHackingLab.astro';
import SafetyAlignmentLab from '../../domains/lab/features/safety-alignment-lab/SafetyAlignmentLab.astro';
import QkvScores from '../../domains/lab/features/qkv-scores/QkvScores.astro';
import ReluFolds from '../../domains/lab/features/relu-folds/ReluFolds.astro';
import RnnVsTransformer from '../../domains/lab/features/rnn-vs-transformer/RnnVsTransformer.astro';
import ResidualStack from '../../domains/lab/features/residual-stack/ResidualStack.astro';
import ScalingSpread from '../../domains/lab/features/scaling-spread/ScalingSpread.astro';
import SoftLookup from '../../domains/lab/features/soft-lookup/SoftLookup.astro';
import SoftmaxTemperature from '../../domains/lab/features/softmax-temperature/SoftmaxTemperature.astro';
import TokenLookup from '../../domains/lab/features/token-lookup/TokenLookup.astro';
import TransformerOverview from '../../domains/lab/features/transformer-overview/TransformerOverview.astro';
import WordSpace from '../../domains/lab/features/word-space/WordSpace.astro';

export const mdxComponents = {
  // Markdown 写的表格也经过这里，换成外面带横向滑动框的版本；作者的写法不变
  table: Table,
  Callout,
  Figure,
  Sidenote,
  Quiz,
  DotProduct,
  MatrixMultiply,
  SoftmaxTemperature,
  TokenLookup,
  WordSpace,
  ContextMix,
  QkvScores,
  SoftLookup,
  AttentionSteps,
  ScalingSpread,
  MultiHead,
  OrderBlind,
  PositionClock,
  PositionHeatmap,
  EncoderLayer,
  FeedForward,
  ReluFolds,
  RnnVsTransformer,
  ResidualStack,
  LayerNorm,
  TransformerOverview,
  AttentionKinds,
  MaskConsistency,
  OutputLayer,
  LossCurve,
  GradientDescent,
  LrSchedule,
  LabelSmoothing,
  Bleu,
  TranslationResults,
  LayerComplexity,
  Ablations,
  MaskPatterns,
  PretrainingTasks,
  InContextLearning,
  ZeroShotStudy,
  ChatReuse,
  RopeRotation,
  RopeDecay,
  ContextExtension,
  NormCompare,
  NormPlacement,
  SwigluGate,
  GqaGrouping,
  KvCacheGrowth,
  ParamBreakdown,
  ModelSizer,
  DataScaleTimeline,
  WebCleaningFunnel,
  JaccardShingles,
  LshCurve,
  QualityFilterPlayground,
  MixAndEpochs,
  BpeStepThrough,
  TokenizerFertility,
  ContaminationDetector,
  ModelCollapseSim,
  MinHashDemo,
  DataAblationLab,
  SequencePackingMask,
  CompressionPredictor,
  TrainingStepWalkthrough,
  ScalingLawExplorer,
  ComputeBudgetCalc,
  TrainingMemoryBreakdown,
  ParallelismExplorer,
  PipelineBubbleSim,
  FloatPrecisionLab,
  ClusterFaultSim,
  LrScheduleAndClipLab,
  BatchNoiseTradeoff,
  ContextParallelLab,
  MoeParamAnatomy,
  MoeRouterStepper,
  MoeBatchFlow,
  LoadBalanceLab,
  FineGrainedCombinatorics,
  MoeSystemCostLab,
  MoeTradeoffWorkbench,
  BaseVsInstructLab,
  ChatTemplateInspector,
  SftDataRecipeLab,
  LoraRankLab,
  QloraMemoryLab,
  SftTradeoffLab,
  PreferenceAnnotationLab,
  RewardModelLab,
  PpoPolicyLab,
  DpoDynamicsLab,
  RewardHackingLab,
  SafetyAlignmentLab,
};
