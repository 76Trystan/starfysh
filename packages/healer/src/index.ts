export {
  buildHealPrompt,
  HealInputError,
  HEALED_STEP_ID_PREFIX,
  INSERT_STEP_SYSTEM_PROMPT,
  SELECTOR_SYSTEM_PROMPT,
  systemPromptFor,
  DEFAULT_PROMPT_SNAPSHOT_MAX_CHARS,
  PROMPT_ERROR_MAX_CHARS,
  PROMPT_OUTLINE_MAX_STEPS,
} from './prompt.js';
export type {
  HealFailure,
  HealInputErrorCode,
  HealPrompt,
  HealPromptInput,
  HealTriage,
} from './prompt.js';

export { parseHealResponse, RATIONALE_MAX_CHARS, RESPONSE_MAX_CHARS } from './response.js';
export type { HealPatchContext, HealResponse, HealResponseErrorCode } from './response.js';

export {
  classifyOutcome,
  pageRequiresField,
  PAGE_REQUIRES_FIELD,
  routeFor,
  triageFailure,
} from './triage.js';
export type { HealerTriage, HealRoute, TriageDecision, TriageOptions } from './triage.js';

export { checkPatchScope, STEP_FIELDS } from './scope.js';
export type { ScopeResult, ScopeViolation, ScopeViolationCode } from './scope.js';

export { checkPatchClass, INSERTABLE_ACTIONS, INSERTED_STEP_MAX_TIMEOUT_MS } from './allowlist.js';
export type { ModelPatchClass } from './allowlist.js';
export type {
  AllowlistResult,
  AllowlistViolation,
  AllowlistViolationCode,
  PatchClass,
} from './allowlist.js';

export { checkPatchReach } from './reach.js';
export type {
  ReachApproval,
  ReachApprovalCode,
  ReachResult,
  ReachViolation,
  ReachViolationCode,
} from './reach.js';

export {
  checkPatchPatterns,
  checkUrlPattern,
  URL_PATTERN_MAX_CHARS,
  URL_PATTERN_MAX_UNBOUNDED,
} from './pattern.js';
export type {
  PatternResult,
  PatternViolation,
  PatternViolationCode,
  UrlPatternProblem,
} from './pattern.js';

export { checkPatch } from './check.js';
export type { PatchCheckName, PatchVerdict, PatchViolation } from './check.js';

export {
  CANDIDATE_ORDER,
  DEFAULT_HEAL_MAX_TOKENS,
  DEFAULT_HEAL_TIMEOUT_MS,
  generateInsertStepPatch,
  generateSelectorPatch,
  MAX_SELECTOR_CANDIDATES,
} from './generate.js';
export type {
  GeneratePatchInput,
  GeneratePatchRejection,
  GeneratePatchResult,
  HealCall,
  InsertStepPatchInput,
  InsertStepPatchResult,
  SelectorPatchInput,
  SelectorPatchRejection,
  SelectorPatchResult,
} from './generate.js';

export { CONFIDENCE_HIGH, CONFIDENCE_MEDIUM, INSERT_STEP_MAX_SCORE, scorePatch } from './score.js';
export type {
  ConfidenceLevel,
  PatchScore,
  ScorePatchInput,
  ScoreSignal,
  ScoreSignalCode,
} from './score.js';

export {
  approvePatch,
  decidePatch,
  DEFAULT_ACCEPTANCE_POLICY,
  MIN_ACCEPT_RUNS,
  verifyPatch,
} from './accept.js';
export type {
  AcceptancePolicy,
  ApprovalReason,
  ApprovalReasonCode,
  ApprovePatchInput,
  ApprovePatchResult,
  DecidePatchInput,
  KnownGood,
  PatchDecision,
  PatchVerification,
  VerificationFailure,
  VerificationFailureCode,
  VerifyPatchInput,
} from './accept.js';

export {
  DEFAULT_HEAL_LIMITS,
  HEAL_WINDOW_MS,
  MemoryHealHistory,
  resolveHealLimits,
} from './limits.js';
export type { HealHistory, HealLimits } from './limits.js';

export {
  compareCandidates,
  printable,
  RENDER_VALUE_MAX_CHARS,
  renderSemanticDiff,
  semanticDiff,
} from './diff.js';
export type {
  CandidateChange,
  CandidateChangeKind,
  FieldChange,
  RankedCandidate,
  SemanticDiff,
} from './diff.js';
export { DOUBT_CONFIDENCE_BELOW, renderReview } from './review.js';
export type { RenderReviewOptions } from './review.js';

export { findReversions, patchRecord } from './revert.js';
export type { PatchRecord, Reversion, ReversionCode } from './revert.js';

export { heal, patchClassOrder } from './heal.js';
export type { HealAttempt, HealCap, HealInput, HealResult, HealVerifyOptions } from './heal.js';

export {
  CORPUS_FILE,
  CORPUS_TEXT_MAX_CHARS,
  CORPUS_VERSION,
  DEFAULT_CORPUS_DIR,
  healRecord,
  JsonlCorpus,
  MemoryCorpus,
  labelRecord,
  parseCorpus,
  promotionRecord,
  readCorpus,
  reviewRecord,
} from './corpus.js';
export type {
  CorpusAttempt,
  CorpusDecision,
  CorpusFailure,
  CorpusOutcome,
  CorpusProblem,
  CorpusRecord,
  CorpusTriage,
  CorpusVerification,
  CorpusWriter,
  HealCorpusRecord,
  HealRecordInput,
  HealTrigger,
  JsonlCorpusOptions,
  LabelCorpusRecord,
  LabelRecordInput,
  LabelSource,
  LabelVerdict,
  PromotionRecordInput,
  ReadCorpusResult,
  ReviewCorpusRecord,
  ReviewRecordInput,
} from './corpus.js';

export { DEFAULT_HEAL_HISTORY_FILE, JsonlHealHistory } from './history.js';
export type { JsonlHealHistoryOptions } from './history.js';

export { promote, promotionPatch, PROMOTION_SCORE } from './promote.js';
export type {
  PromoteInput,
  PromoteResult,
  PromotionAttempt,
  PromotionPatchResult,
  PromotionSkip,
  PromotionSkipReason,
} from './promote.js';

export { SHADOW_AUTO_POLICY, shadowDecision } from './shadow.js';
export type { ShadowDecision } from './shadow.js';

export { corpusReport, renderReport, SCORE_BANDS } from './report.js';
export type {
  CorpusReport,
  FalseHealSummary,
  ReportSummary,
  ScoreBand,
  ScoreBandSummary,
  ShadowSummary,
} from './report.js';
