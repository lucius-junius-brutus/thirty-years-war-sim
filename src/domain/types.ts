export type ReviewStatus = "draft" | "needs_review" | "reviewed" | "inferred";
export type Confidence = "low" | "medium" | "high";
export type EvidenceLayer = "primary" | "scholarly" | "reference";
export type CounterfactualSourceStatus =
  | "wilson_direct"
  | "wilson_inference"
  | "game_inference";
export type AccessStatus =
  | "downloaded"
  | "reference_only"
  | "official_ebook_or_library_access"
  | "local_copy_needed"
  | "user_provided_file_needed"
  | "pending_download"
  | "sample_only";
export type ReadingStatus =
  | "not_started"
  | "needs_direct_reading"
  | "in_progress"
  | "notes_recorded"
  | "extraction_ready";

export type PressureKey =
  | "imperial_authority"
  | "confessional_legitimacy"
  | "estate_trust"
  | "fiscal_capacity"
  | "military_dependence"
  | "foreign_intervention_risk"
  | "dynastic_security"
  | "devastation";

export type PressureMap = Record<PressureKey, number>;

export interface SourceRecord {
  id: string;
  title: string;
  author: string;
  year: number;
  source_type: string;
  evidence_layer: EvidenceLayer;
  access_status: AccessStatus;
  reading_status: ReadingStatus;
  copyright_status: string;
  use_policy: string;
  url: string;
  local_paths?: string[];
  notes_path?: string;
  notes: string;
}

export interface ScholarlyReadingQueueItem {
  source_id: string;
  priority: number;
  read_for: string[];
  status: ReadingStatus;
  access_notes: string;
  notes_path?: string;
}

export interface PhaseRecord {
  id: string;
  name: string;
  start_year: number;
  end_year: number;
  summary: string;
  source_refs: string[];
  review_status: ReviewStatus;
}

export interface ActorRecord {
  id: string;
  name: string;
  lifespan: string;
  actor_type: string;
  confession: string;
  summary: string;
  source_refs: string[];
  review_status: ReviewStatus;
}

export interface PowerCenterRecord {
  id: string;
  name: string;
  power_center_type: string;
  summary: string;
  source_refs: string[];
  review_status: ReviewStatus;
}

export interface RelationshipRecord {
  id: string;
  from_id: string;
  to_id: string;
  dimensions: Record<
    | "confessional_alignment"
    | "dynastic_interest"
    | "constitutional_alignment"
    | "military_dependence"
    | "financial_dependence"
    | "territorial_ambition"
    | "foreign_policy_pressure"
    | "personal_trust"
    | "strategic_dependence"
    | "fear_of_overreach",
    number
  >;
  summary: string;
  source_refs: string[];
  review_status: ReviewStatus;
}

export interface GameVariableRecord {
  // The role this axis framing belongs to. Axis ids are a shared vocabulary, so
  // each role defines its own labels/valence for the axes it uses.
  role_id: string;
  id: PressureKey;
  name: string;
  description: string;
  low_label: string;
  high_label: string;
  high_is_dangerous: boolean;
}

// Authored prose for a collapse ending, keyed by the axis that triggers it.
export interface CollapseEndingRecord {
  title: string;
  legacy: string;
  inheritance: string;
  comparison: string;
  path_signals: string[];
}

// A condition on the final game state for a (non-failure) outcome ending. All
// present fields must hold (AND).
export interface OutcomeConditionRecord {
  all_of_tags?: string[]; // every tag present
  none_of_tags?: string[]; // no tag present
  any_of_tags?: string[][]; // each group: at least one present (AND across groups)
  min_dangers?: number;
  max_dangers?: number;
  min_strengths?: number;
  max_strengths?: number;
  pressures?: PressureConditionRecord[];
}

// A nuanced ending. The first ending (in role order) whose `match` is satisfied
// wins; an ending with no `match` is the always-true default and is listed last.
export interface OutcomeEndingRecord {
  title: string;
  legacy: string;
  inheritance: string;
  comparison: string;
  path_signals?: string[];
  // A survived-but-beaten ending (the reign runs its course, but the cause is
  // lost). Not a collapse; counts as a failure for the no-easy-out gate.
  defeat?: boolean;
  // OR of conditions; the ending matches if any condition holds. Absent/empty = default.
  match?: OutcomeConditionRecord[];
}

// An additive ending note, appended whenever one of its tags is present.
export interface OutcomePathSignalRecord {
  any_of_tags: string[];
  signal: string;
}

// A standing policy the council follows when it settles ordinary business for
// you. Each stance weights the pressures it favours when picking a course.
export interface PolicyStanceRecord {
  id: string;
  label: string;
  summary: string;
  weights: Partial<PressureMap>;
}

export interface PolicyRecord {
  id: string;
  name: string;
  default: string;
  stances: PolicyStanceRecord[];
}

// A promise given to a party by choosing an option (makes_promises). It is kept
// or broken by later tags or options; breaking it costs the penalty (and may add
// tags, e.g. an ally who turns away).
export interface PromiseRecord {
  id: string;
  party: string;
  text: string;
  kept_by_tags?: string[];
  broken_by_tags?: string[];
  broken_by_options?: string[];
  kept_text?: string;
  broken_text: string;
  penalty: Partial<PressureMap>;
  penalty_tags?: string[];
  reward?: Partial<PressureMap>;
}

export interface PlayableRoleRecord {
  id: string;
  actor_id: string;
  name: string;
  office: string;
  why_playable: string;
  player_wants: string[];
  constraints: string[];
  resources: string[];
  success_conditions: string[];
  failure_conditions: string[];
  mvp_suitable: boolean;
  initial_pressures: PressureMap;
  // Order (most fatal first) used to pick which collapse ending to show when
  // more than one axis has collapsed.
  failure_priority: PressureKey[];
  // Per-axis collapse ending prose for this role.
  collapse_endings: Partial<Record<PressureKey, CollapseEndingRecord>>;
  // Non-failure endings, evaluated in order (first match wins; default last).
  outcome_endings: OutcomeEndingRecord[];
  // Additive ending notes appended when their tags are present.
  outcome_path_signals: OutcomePathSignalRecord[];
  // The header woodcut to show, by phase, with a fallback.
  woodcuts: { default: string; by_phase: Record<string, string> };
  // The seal/crest shown in the masthead while this reign is on screen.
  crest: string;
  // Character-portrait framing for the role-select page: an epithet, a dramatic
  // dek, and 2-4 labelled beats (e.g. The position / The temptation / The risk).
  epithet: string;
  portrait_dek: string;
  portrait_beats: { label: string; text: string }[];
  // The outcome the historical line should reach (acceptance gate G1). Optional.
  historical_outcome?: string;
  policies?: PolicyRecord[];
  // What it costs (once) to change a standing policy mid-reign.
  policy_change_cost?: Partial<PressureMap>;
  promises?: PromiseRecord[];
  // For a losing/claimant role, the "no easy out" gate (G2) checks that neither
  // extreme reaches one of these clean-victory outcomes (rather than the default
  // check that both extremes collapse). Optional.
  clean_victory_titles?: string[];
  source_refs: string[];
  review_status: ReviewStatus;
}

export interface CausalClaimRecord {
  id: string;
  historical_fact: string;
  source_backed_interpretation: string;
  causal_claim: string;
  game_abstraction: string;
  player_facing_text: string;
  mechanical_effect: string;
  confidence: Confidence;
  review_status: ReviewStatus;
  source_refs: string[];
}

export interface DecisionPointRecord {
  id: string;
  actor_or_power_center_id: string;
  date_label: string;
  situation: string;
  known_constraints: string[];
  plausible_options: string[];
  stakes: string;
  causal_claim_ids: string[];
  confidence: Confidence;
  review_status: ReviewStatus;
  source_refs: string[];
}

export interface ScheduledEffectRecord {
  after: number;
  effects?: Partial<PressureMap>;
  memory_tags?: string[];
  note: string;
}

// A condition on memory tags (and optionally pressures), all present fields AND'd.
export interface StateConditionRecord {
  all_of_tags?: string[];
  any_of_tags?: string[];
  none_of_tags?: string[];
  pressures?: PressureConditionRecord[];
}

// One thing that tells for or against you in a contested course (a battle, a
// siege, a vote). Active when its `when` condition holds on the current state.
export interface ContestFactorRecord {
  label: string;
  weight: number;
  when: StateConditionRecord;
}

// How a contested course can turn out. Outcomes are tried in order; the first
// whose `min_score` the tally meets wins. The last should omit `min_score`.
export interface ContestOutcomeRecord {
  id: string;
  label: string;
  // The odds as the player reads them before committing (e.g. "The odds favour you").
  prospect: string;
  min_score?: number;
  consequence: string;
  effects?: Partial<PressureMap>;
  memory_tags?: string[];
}

// A course whose result is not settled by the choice alone: what came before —
// allies won, money raised, enemies made — decides it. Deterministic, and shown
// to the player as the factors in play, so preparation is legible.
export interface ContestRecord {
  title: string;
  base_score?: number;
  factors: ContestFactorRecord[];
  outcomes: ContestOutcomeRecord[];
}

export interface CardOptionRecord {
  id: string;
  label: string;
  consequence: string;
  effects: Partial<PressureMap>;
  causal_claim_ids: string[];
  scheduled_effects?: ScheduledEffectRecord[];
  historical_option?: boolean;
  memory_tags?: string[];
  research_tags?: string[];
  counterfactual_source_status?: CounterfactualSourceStatus;
  requires_pressures?: PressureConditionRecord[];
  requires_memory_tags?: string[];
  // At least one of these tags must be present.
  requires_any_memory_tags?: string[];
  excludes_memory_tags?: string[];
  unavailable_text?: string;
  hidden_when_unavailable?: boolean;
  contest?: ContestRecord;
  // Promises (by id, from the role's promises) given by taking this course.
  makes_promises?: string[];
}

export interface CardMemoryVariantRecord {
  required_memory_tags: string[];
  title?: string;
  date_label?: string;
  briefing?: string;
  situation?: string;
}

export interface PressureConditionRecord {
  pressure: PressureKey;
  min?: number;
  max?: number;
}

export interface PressureThresholdRecord {
  // The role whose pressure landscape this threshold belongs to.
  role_id: string;
  id: string;
  pressure: PressureKey;
  kind: "reward" | "warning" | "crisis";
  condition: PressureConditionRecord;
  label: string;
  summary: string;
  memory_tags: string[];
  // For crisis thresholds only: whether running past this line into collapse is
  // by itself reign-ending ("terminal") or ruinous-but-survivable ("severe").
  // A reign ends when any terminal pressure collapses, or when two or more
  // severe pressures collapse at once. Absent on reward/warning thresholds.
  collapse_tier?: "terminal" | "severe";
  source_refs: string[];
  review_status: ReviewStatus;
}

export interface CardPressureVariantRecord {
  conditions: PressureConditionRecord[];
  title?: string;
  date_label?: string;
  briefing?: string;
  situation?: string;
}

export interface CardContextLinkRecord {
  term: string;
  dossier_id: string;
}

export interface ForcedCourseRecord {
  requires_pressures: PressureConditionRecord[];
  option_id: string;
  note: string;
}

export interface CardRecord {
  id: string;
  role_id: string;
  decision_point_id?: string;
  phase_id: string;
  // A bespoke woodcut for this specific event, as a path under assets/ (e.g.
  // "woodcuts/card_x.svg"). Falls back to the role's per-phase band if absent.
  woodcut?: string;
  date_label: string;
  title: string;
  briefing: string;
  situation: string;
  historian_note: string;
  source_refs: string[];
  causal_claim_ids: string[];
  review_status: ReviewStatus;
  requires_memory_tags?: string[];
  // At least one of these tags must be present (an OR gate for branch cards).
  requires_any_memory_tags?: string[];
  excludes_memory_tags?: string[];
  requires_pressures?: PressureConditionRecord[];
  memory_variants?: CardMemoryVariantRecord[];
  pressure_variants?: CardPressureVariantRecord[];
  context_links?: CardContextLinkRecord[];
  forced_course?: ForcedCourseRecord;
  // A decision put to the player in person. Other cards are council business,
  // settled by standing policy unless the player takes them in hand. Any card
  // with a contested course is a turning point.
  turning_point?: boolean;
  options: CardOptionRecord[];
}

export interface DossierRecord {
  id: string;
  title: string;
  dossier_type:
    | "person"
    | "document"
    | "institution"
    | "concept"
    | "place"
    | "treaty";
  summary: string;
  why_it_matters: string;
  source_refs: string[];
  review_status: ReviewStatus;
}

export interface GameDatabase {
  sources: SourceRecord[];
  phases: PhaseRecord[];
  actors: ActorRecord[];
  power_centers: PowerCenterRecord[];
  relationships: RelationshipRecord[];
  game_variables: GameVariableRecord[];
  pressure_thresholds: PressureThresholdRecord[];
  playable_roles: PlayableRoleRecord[];
  causal_claims: CausalClaimRecord[];
  decision_points: DecisionPointRecord[];
  dossiers: DossierRecord[];
  cards: CardRecord[];
}
